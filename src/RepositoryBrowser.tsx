import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { downloadFile, listDirectory, parseRepositoryUrl } from './github'
import type { RemoteFile, Repository } from './github'

type Directory = Awaited<ReturnType<typeof listDirectory>>

export default function RepositoryBrowser({
  visible,
  onOpenFile,
  children,
}: {
  visible: boolean
  onOpenFile: (name: string, remote: RemoteFile) => Promise<boolean | undefined>
  children: ReactNode
}) {
  const [url, setUrl] = useState('')
  const [folder, setFolder] = useState<{ repository: Repository; path: string[]; directory: Directory } | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [editingUrl, setEditingUrl] = useState(false)
  const activeRequest = useRef<AbortController | null>(null)
  const directories = useRef(new Map<string, Directory>())
  const folderHeading = useRef<HTMLHeadingElement>(null)
  const urlInput = useRef<HTMLInputElement>(null)
  const openedRow = useRef<HTMLButtonElement | null>(null)

  useEffect(() => () => activeRequest.current?.abort(), [])
  useEffect(() => {
    if (folder) {
      folderHeading.current?.focus({ preventScroll: true })
      folderHeading.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }, [folder])
  useLayoutEffect(() => {
    if (editingUrl) urlInput.current?.focus()
  }, [editingUrl])
  useLayoutEffect(() => {
    if (visible && openedRow.current) {
      // Return to the file just read, even when it was far down the folder list.
      openedRow.current.focus()
      openedRow.current = null
    }
  }, [visible])

  function startRequest() {
    // Cancel the last action so a slow request cannot overwrite newer navigation.
    activeRequest.current?.abort()
    const request = new AbortController()
    activeRequest.current = request
    setError('')
    return request
  }

  function reportFailure(error: unknown, signal: AbortSignal) {
    if (signal.aborted) return
    const message = error instanceof Error && !(error instanceof TypeError)
      ? error.message
      : 'Could not reach GitHub. Try again.'
    setError(message)
  }

  async function openFolder(repository: Repository, path: string[], request = startRequest()) {
    const key = path.join('/')
    setStatus('Loading folder…')
    try {
      // The cache belongs to the current repository and lasts until the next URL submission.
      const directory = directories.current.get(key) ?? await listDirectory(repository, path, request.signal)
      if (request.signal.aborted) return
      directories.current.set(key, directory)
      setFolder({ repository, path, directory })
      setEditingUrl(false)
    } catch (error) {
      reportFailure(error, request.signal)
    } finally {
      if (!request.signal.aborted) setStatus('')
    }
  }

  function openRepository(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const repository = parseRepositoryUrl(url)
      const request = startRequest()
      directories.current.clear()
      setFolder(null)
      void openFolder(repository, [], request)
    } catch (error) {
      activeRequest.current?.abort()
      setStatus('')
      setError(error instanceof Error ? error.message : 'Enter a public GitHub repository URL.')
    }
  }

  async function openEntry(entry: Directory['entries'][number], row: HTMLButtonElement) {
    if (!folder) return
    const { repository, path } = folder
    if (entry.type === 'dir') {
      await openFolder(repository, [...path, entry.name])
      return
    }

    const { signal } = startRequest()
    const location = { repository, path: [...path, entry.name] }
    setStatus(`Opening ${entry.name}…`)
    try {
      const opened = await onOpenFile(entry.name, { location, load: downloadFile(location, signal, entry.size), signal })
      if (opened) openedRow.current = row
    } catch (error) {
      reportFailure(error, signal)
    } finally {
      if (!signal.aborted) setStatus('')
    }
  }

  return (
    <section className="repository-browser" data-browsing={folder !== null} aria-label="GitHub repository browser">
      {(!folder || editingUrl) && (
        <div className="repository-entry-panel">
          <form className="repository-form" onSubmit={openRepository}>
            <label htmlFor="repository-url">Public GitHub repository</label>
            <div className="repository-controls">
              <input
                id="repository-url"
                ref={urlInput}
                type="url"
                value={url}
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="url"
                enterKeyHint="go"
                placeholder="https://github.com/owner/repo"
                onChange={(event) => setUrl(event.currentTarget.value)}
                required
              />
              <button className="open-file" type="submit">Browse repository <span aria-hidden="true">→</span></button>
            </div>
          </form>
          <div className="start-actions">{children}</div>
        </div>
      )}
      {folder && (
        <div className="repository-folder">
          <div className="repository-heading">
            <h2 tabIndex={-1} ref={folderHeading}>
              <span>{folder.repository.owner}/<wbr /></span>{folder.repository.name}
            </h2>
            <button
              className="repository-change try-example"
              type="button"
              aria-expanded={editingUrl}
              onClick={() => setEditingUrl((open) => !open)}
            >
              {editingUrl ? 'Cancel' : 'Change repository'}
            </button>
          </div>
          <nav aria-label="Repository path">
            <ol className="repository-path">
              {['Root', ...folder.path].map((name, index) => (
                <li key={index}>
                  {index === folder.path.length ? <span aria-current="location">{name}</span> : (
                    <button type="button" onClick={() => void openFolder(folder.repository, folder.path.slice(0, index))}>
                      {name}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </div>
      )}
      <p className="repository-status" role="status">{status}</p>
      {error && <p className="file-error" role="alert">{error}</p>}
      {folder && (
        <div className="repository-list">
          {folder.directory.atLimit && <p className="repository-note">GitHub returns up to 1,000 items per folder.</p>}
          {folder.directory.entries.length === 0 ? <p className="repository-note">No browsable files or folders here.</p> : (
            <ul className="repository-entries">
              {folder.directory.entries.map((entry) => (
                <li key={entry.name}>
                  <button type="button" onClick={(event) => void openEntry(entry, event.currentTarget)}>
                    <span className="repository-entry-icon" data-kind={entry.type} role="img" aria-label={entry.type === 'dir' ? 'Folder' : 'File'} />
                    <span>{entry.name}</span>
                    <span className="repository-entry-chevron" aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
