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

export async function highlightCodeBlocks(root: DocumentFragment) {
  // Micromark turns a fence such as ```py into <pre><code class="language-py">.
  // The selector picks only those blocks, leaving unlabeled code alone.
  const blocks = root.querySelectorAll<HTMLElement>(`pre > code[class^="${languagePrefix}"]`)
  if (!blocks.length) return

  // import() lets the browser download Shiki when a document needs it.
  // If that download fails, the document can still use Micromark's plain code blocks.
  const shiki = await import('shiki').catch(() => undefined)
  if (!shiki) return

  // Start the jobs together so independent grammar downloads can run in parallel.
  await Promise.all(Array.from(blocks, async (code) => {
    const label = code.className.slice(languagePrefix.length).toLowerCase()
    const language = extraAliases.get(label) ?? label
    const pre = code.parentElement
    if (!pre || !Object.hasOwn(shiki.bundledLanguages, language)) return

    try {
      // codeToHtml reuses Shiki's highlighter and loads this language and its
      // dependencies on demand. textContent provides the original source as text.
      const html = await shiki.codeToHtml(code.textContent, {
        lang: language as BundledLanguage,
        themes: { light: 'github-light', dark: 'github-dark' },
        // Shiki writes both palettes as CSS variables. Switching themes needs
        // only a CSS change, so the document does not have to be parsed again.
        defaultColor: false,
        tabindex: 0,
        transformers: [{
          code(node) {
            // Preserve the Markdown fence class on the new <code> element.
            this.addClassToHast(node, code.className)
          },
        }],
      })

      // Shiki returns its own escaped <pre><code> markup. Replace the old block
      // inside the detached fragment only after the highlighted version is ready.
      pre.outerHTML = html
    } catch {
      // Keep the original escaped block if its grammar cannot load or render.
    }
  }))
}
