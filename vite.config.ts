import react from '@vitejs/plugin-react'
import hljs from 'highlight.js'
import type { Language } from 'highlight.js'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

function embeddedLanguages(grammar: Language) {
  const visited = new WeakSet<object>()
  const languages = new Set<string>()

  function visit(value: unknown) {
    if (!value || typeof value !== 'object' || visited.has(value)) return
    visited.add(value)

    if ('subLanguage' in value) {
      const { subLanguage } = value
      if (typeof subLanguage === 'string') languages.add(subLanguage)
      if (Array.isArray(subLanguage)) {
        for (const language of subLanguage) languages.add(language)
      }
    }

    for (const child of Object.values(value)) visit(child)
  }

  visit(grammar)
  return [...languages]
}

function highlightLanguages(): Plugin {
  const id = 'virtual:highlight-languages'

  return {
    name: 'tapnotch-highlight-languages',
    resolveId(source) {
      if (source === id) return `\0${id}`
    },
    load(source) {
      if (source !== `\0${id}`) return

      // Use the full registry in Vite only. The browser receives lazy imports and metadata.
      const names = hljs.listLanguages()
      const aliases: Record<string, string> = Object.create(null)
      const embedded: Record<string, string[]> = Object.create(null)
      for (const name of names) {
        const grammar = hljs.getLanguage(name)!
        for (const alias of grammar.aliases ?? []) aliases[alias.toLowerCase()] = name
        const dependencies = embeddedLanguages(grammar)
        if (dependencies.length) embedded[name] = dependencies
      }
      for (const name of names) aliases[name] = name

      const loaders = names.map((name) =>
        `${JSON.stringify(name)}: () => import(${JSON.stringify(`highlight.js/lib/languages/${name}`)})`,
      )

      return `
        export const loaders = { ${loaders.join(',\n')} }
        export const aliases = ${JSON.stringify(aliases)}
        export const embedded = ${JSON.stringify(embedded)}
      `
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), highlightLanguages()],
})
