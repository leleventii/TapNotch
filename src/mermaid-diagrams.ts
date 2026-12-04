const MAX_DIAGRAMS = 16
const MAX_DIAGRAM_LENGTH = 16_384
let diagramId = 0

export async function renderMermaidDiagrams(root: DocumentFragment) {
  const blocks = root.querySelectorAll<HTMLElement>('pre > code.language-mermaid')
  if (!blocks.length) return

  // Load the renderer only when the document contains a Mermaid fence.
  const mermaid = await import('mermaid').then((module) => module.default).catch(() => null)
  if (!mermaid) return
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    htmlLabels: false,
    maxTextSize: MAX_DIAGRAM_LENGTH,
    maxEdges: 300,
    secure: [
      'secure', 'securityLevel', 'startOnLoad', 'suppressErrorRendering', 'maxTextSize', 'maxEdges',
      'htmlLabels', 'dompurifyConfig', 'themeCSS',
    ],
  })

  for (const code of Array.from(blocks).slice(0, MAX_DIAGRAMS)) {
    const source = code.textContent.trim()
    if (!source || source.length > MAX_DIAGRAM_LENGTH) continue
    try {
      const { svg } = await mermaid.render(`tapnotch-diagram-${++diagramId}`, source)
      // An SVG loaded as an image has no interactive document or script context.
      const image = document.createElement('img')
      image.className = 'mermaid-diagram'
      image.alt = 'Mermaid diagram'
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
      code.parentElement?.replaceWith(image)
    } catch {
      // Keep the original fence visible if Mermaid cannot render this diagram.
    }
  }
}
