import { isMarkdownFile, MAX_MARKDOWN_SIZE_KIB } from './source'

export type Repository = { owner: string; name: string }
export type RepositoryFile = { repository: Repository; path: string[]; ref?: string }
export type RepositoryLink = RepositoryFile & { fragment: string; href: string }
export type RemoteFile = {
  location: RepositoryFile
  signal: AbortSignal
  load: Promise<File>
  fragment?: string
}
type RepositoryEntry = { name: string; type: 'dir' | 'file'; size: number }

const MAX_SOURCE_SIZE_KIB = 1024
export const MAX_DIRECTORY_ENTRIES = 1000

export function parseRepositoryUrl(input: string): Repository {
  const match = /^https:\/\/github\.com\/([a-z0-9-]+)\/([a-z0-9_.-]+)\/?$/i.exec(input.trim())
  const name = match?.[2].replace(/\.git$/i, '')
  if (!match || !name || name === '.' || name === '..') {
    throw new Error('Enter a repository URL like https://github.com/owner/repo.')
  }
  return { owner: match[1], name }
}

export function resolveRepositoryLink(file: RepositoryFile, href: string): RepositoryLink | null {
  const { repository } = file
  const base = 'https://tapnotch.invalid'
  try {
    const url = new URL(href, `${base}/${file.path.map(encodeURIComponent).join('/')}`)
    if (url.pathname.endsWith('/') || url.search) return null

    let segments = url.pathname.slice(1).split('/').map(decodeURIComponent)
    let ref = file.ref
    if (url.origin !== base || /^(?:[a-z][a-z\d+.-]*:|[\\/]{2})/i.test(href)) {
      const [owner, name, view, linkedRef, ...path] = segments
      if (url.origin !== 'https://github.com' || url.username || url.password ||
          owner.toLowerCase() !== repository.owner.toLowerCase() ||
          name?.toLowerCase() !== repository.name.toLowerCase() || view !== 'blob' || !linkedRef) return null
      ref = linkedRef
      segments = path
    }

    // Keep decoded path components separate so encoded slashes cannot change the API route.
    if (!segments.length || segments.some((segment) => (
      !segment || segment === '.' || segment === '..' || segment.includes('/') ||
      segment.includes('\\') || segment.includes('\0')
    ))) return null
    const path = segments.map(encodeURIComponent).join('/')
    const githubUrl = `https://github.com/${repository.owner}/${repository.name}/blob/${encodeURIComponent(ref ?? 'HEAD')}/${path}`
    return { repository, path: segments, ref, fragment: decodeURIComponent(url.hash), href: githubUrl + url.hash }
  } catch {
    // A malformed URL or percent escape should leave the rest of the document readable.
    return null
  }
}

async function requestContents(
  repository: Repository,
  path: string[],
  accept: string,
  signal: AbortSignal,
  ref?: string,
) {
  // Build requests from validated names. The pasted URL and API-provided download URLs
  // never become fetch destinations. Without a ref, GitHub uses the default branch.
  const base = `https://api.github.com/repos/${repository.owner}/${repository.name}/contents`
  const url = new URL(path.length ? `${base}/${path.map(encodeURIComponent).join('/')}` : base)
  if (ref) url.searchParams.set('ref', ref)
  const response = await fetch(url, {
    headers: { Accept: accept },
    credentials: 'omit',
    redirect: 'error',
    signal,
  })

  if (response.status === 404) throw new Error('GitHub could not find this item. Check that the repository is public and the item still exists.')
  if (response.status === 429 || (response.status === 403 && (
    response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')
  ))) {
    throw new Error('GitHub’s request limit was reached. Wait a while before trying again.')
  }
  if (!response.ok) throw new Error(`GitHub could not load this item (HTTP ${response.status}).`)
  return response
}

export async function listDirectory(repository: Repository, path: string[], signal: AbortSignal) {
  const response = await requestContents(repository, path, 'application/vnd.github+json', signal)
  const data: unknown = await response.json()
  if (!Array.isArray(data)) throw new Error('GitHub did not return a folder.')

  const entries = data.filter((entry): entry is RepositoryEntry => (
    entry && (entry.type === 'dir' || entry.type === 'file') &&
    typeof entry.name === 'string' && entry.name !== '' &&
    entry.name !== '.' && entry.name !== '..' && !entry.name.includes('/') &&
    Number.isSafeInteger(entry.size) && entry.size >= 0
  ))
  entries.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, undefined, { numeric: true }))
  return { entries, atLimit: data.length >= MAX_DIRECTORY_ENTRIES }
}

export async function downloadFile(
  location: RepositoryFile,
  signal: AbortSignal,
  listedSize?: number,
) {
  const { repository, path, ref } = location
  const name = path[path.length - 1]
  const limitKiB = isMarkdownFile(name) ? MAX_MARKDOWN_SIZE_KIB : MAX_SOURCE_SIZE_KIB
  const limit = limitKiB * 1024
  const oversized = () => new Error(`This file is too large to preview. The limit is ${limitKiB} KiB.`)
  if (listedSize !== undefined && listedSize > limit) throw oversized()

  const response = await requestContents(repository, path, 'application/vnd.github.raw+json', signal, ref)
  if (response.headers.get('content-type')?.startsWith('application/json')) {
    await response.body?.cancel()
    throw new Error('This link points to a folder or another item that cannot be previewed as a file.')
  }
  if (!response.body) throw new Error('GitHub did not return the file contents.')

  // A file can change after the folder listing. Stop reading once the actual body exceeds the limit.
  const reader = response.body.getReader()
  const chunks: BlobPart[] = []
  let bytes = 0
  try {
    let chunk = await reader.read()
    while (!chunk.done) {
      bytes += chunk.value.byteLength
      if (bytes > limit) {
        await reader.cancel()
        throw oversized()
      }
      chunks.push(chunk.value)
      chunk = await reader.read()
    }
  } finally {
    reader.releaseLock()
  }

  return new File(chunks, name)
}
