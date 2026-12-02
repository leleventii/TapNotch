import hljs from 'highlight.js/lib/core'
import { aliases, embedded, loaders } from 'virtual:highlight-languages'

const languageLoads = new Map<string, Promise<boolean>>()

function loadLanguage(language: string) {
  const existing = languageLoads.get(language)
  if (existing) return existing

  const loading = loaders[language]()
    .then(({ default: grammar }) => {
      hljs.registerLanguage(language, grammar)
      return true
    })
    .catch(() => {
      languageLoads.delete(language)
      return false
    })
  languageLoads.set(language, loading)
  return loading
}

function resolveLanguage(label: string) {
  const name = label.toLowerCase()
  return Object.hasOwn(aliases, name) ? aliases[name] : undefined
}

function collectLanguages(language: string, required: Set<string>) {
  if (required.has(language)) return
  required.add(language)

  for (const label of embedded[language] ?? []) {
    const dependency = resolveLanguage(label)
    if (dependency) collectLanguages(dependency, required)
  }
}

export async function highlightCodeBlocks(root: DocumentFragment) {
  const blocks = new Map<HTMLElement, string>()
  const required = new Set<string>()

  for (const code of root.querySelectorAll<HTMLElement>('pre > code')) {
    // Micromark puts the language declared after the opening fence in this class.
    const label = Array.from(code.classList)
      .find((className) => className.startsWith('language-'))?.slice('language-'.length)
    const language = label && resolveLanguage(label)
    if (!language) continue

    blocks.set(code, language)
    collectLanguages(language, required)
  }

  // Keep the original escaped text if a grammar cannot be loaded.
  const loaded = await Promise.all(
    [...required].map(async (language) => [language, await loadLanguage(language)] as const),
  )
  const available = new Map(loaded)
  for (const [code, language] of blocks) {
    if (available.get(language)) {
      code.innerHTML = hljs.highlight(code.textContent, { language }).value
    }
  }
}
