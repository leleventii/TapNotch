declare module 'virtual:highlight-languages' {
  import type { LanguageFn } from 'highlight.js'

  export const loaders: Record<string, () => Promise<{ default: LanguageFn }>>
  export const aliases: Record<string, string>
  export const embedded: Record<string, string[]>
}
