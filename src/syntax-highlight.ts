import type { BundledLanguage } from 'shiki'

const languagePrefix = 'language-'

// Shiki already knows aliases such as py, tsx, and c++.
// Keep a few common fence labels that worked with the previous highlighter.
const extraAliases = new Map([
  ['golang', 'go'],
  ['hpp', 'cpp'],
  ['hxx', 'cpp'],
  ['cxx', 'cpp'],
  ['svg', 'xml'],
  ['xhtml', 'xml'],
])

export async function highlightCode(source: string, label: string) {
  // Both a Markdown fence and a source file can supply a language label.
  // Shiki knows the full catalog, so TapNotch only needs to normalize the label.
  const normalized = label.toLowerCase()
  const language = extraAliases.get(normalized) ?? normalized

  try {
    // import() lets the browser download Shiki when a document needs it.
    const shiki = await import('shiki')
    if (!Object.hasOwn(shiki.bundledLanguages, language)) return null

    // codeToHtml loads the language and its dependencies on demand. It escapes
    // the original source and returns a <pre><code> block with both palettes.
    return await shiki.codeToHtml(source, {
      lang: language as BundledLanguage,
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      tabindex: 0,
      transformers: [{
        code(node) {
          this.addClassToHast(node, `${languagePrefix}${label}`)
        },
      }],
    })
  } catch {
    // A failed download or grammar should still leave the original code readable.
    return null
  }
}

export async function highlightCodeBlocks(root: DocumentFragment) {
  // Micromark turns a fence such as ```py into <pre><code class="language-py">.
  // The selector picks only those blocks, leaving unlabeled code alone.
  const blocks = root.querySelectorAll<HTMLElement>(`pre > code[class^="${languagePrefix}"]`)
  // Start the jobs together so independent grammar downloads can run in parallel.
  await Promise.all(Array.from(blocks, async (code) => {
    const pre = code.parentElement
    if (!pre) return
    const label = code.className.slice(languagePrefix.length)
    const html = await highlightCode(code.textContent, label)
    if (html) pre.outerHTML = html
  }))
}
