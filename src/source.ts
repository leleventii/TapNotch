import { highlightCode } from './syntax-highlight'

export const MAX_MARKDOWN_SIZE_KIB = 512
const MAX_HIGHLIGHTED_SOURCE_BYTES = 512 * 1024

export function isMarkdownFile(name: string) {
  return /\.(md|markdown)$/i.test(name)
}

// Most extensions are already Shiki IDs or aliases, including rs, tsx, and vue.
// This table only handles file names and extensions that use a different label.
const fileNames = new Map([
  ['.bashrc', 'bash'],
  ['.env', 'dotenv'],
  ['.zshrc', 'zsh'],
  ['cmakelists.txt', 'cmake'],
  ['gemfile', 'ruby'],
  ['gnumakefile', 'makefile'],
  ['justfile', 'just'],
  ['rakefile', 'ruby'],
])

const extensions = new Map([
  ['gradle', 'groovy'],
  ['h', 'c'],
  ['ipynb', 'json'],
  ['ksh', 'shellscript'],
  ['m', 'objective-c'],
  ['pl', 'perl'],
  ['pyw', 'python'],
])

function languageFromFileName(fileName: string) {
  const name = fileName.toLowerCase()
  if (name.startsWith('.env.')) return 'dotenv'
  if (name.startsWith('dockerfile.')) return 'dockerfile'
  const extension = name.slice(name.lastIndexOf('.') + 1)
  return fileNames.get(name) ?? extensions.get(extension) ?? extension
}

export async function readSourceFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  // UTF-16 files identify their byte order with a byte order mark (BOM).
  let encoding = 'utf-8'
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le'
  if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be'

  // Strict decoding reports invalid bytes instead of displaying replacement characters.
  const text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
  if (text.includes('\0')) throw new Error('The file contains binary data.')
  return text
}

export async function renderSource(file: File, text: string) {
  const language = languageFromFileName(file.name)
  // Large sources stay readable as plain text and skip Shiki tokenization.
  const canHighlight = text && language && file.size <= MAX_HIGHLIGHTED_SOURCE_BYTES
    && language !== 'txt' && language !== 'text'

  return {
    kind: 'source' as const,
    name: file.name,
    text,
    html: canHighlight ? await highlightCode(text, language) : null,
  }
}
