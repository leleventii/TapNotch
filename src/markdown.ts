import { micromark } from 'micromark'
import { gfmTable, gfmTableHtml } from 'micromark-extension-gfm-table'
import { highlightMark, highlightMarkHtml } from 'micromark-extension-highlight-mark'
import { resolveRepositoryLink } from './github'
import type { RepositoryFile, RepositoryLink } from './github'
import { renderMermaidDiagrams } from './mermaid-diagrams'
import { highlightCodeBlocks } from './syntax-highlight'

export async function renderMarkdown(markdown: string, file?: RepositoryFile) {
  const template = document.createElement('template')

  // micromark escapes raw HTML and strips unsafe URL protocols by default.
  template.innerHTML = micromark(markdown, {
    extensions: [gfmTable(), highlightMark()],
    htmlExtensions: [gfmTableHtml(), highlightMarkHtml],
  })

  const anchors = new Map<string, string>()
  const usedSlugs = new Set<string>()

  //i take the headings parsed so for example an md # Title is now <h1>Title</h1>
  const headingElements = template.content.querySelectorAll<HTMLHeadingElement>('h1, h2, h3, h4, h5, h6')
  const headings = Array.from(headingElements, (heading) => {
    const title = heading.textContent.trim() || 'Section' //if the heading doesn't have text we use placeholder Setion
    
    //for slug i mean an heading trasformed to be an html id we can use with href
    const baseSlug = title.toLowerCase()
      // Keep Unicode letters, accent marks, numbers, whitespace, underscores, and hyphens.
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
      // Collapse each run of whitespace into one hyphen.
      .replace(/\s+/g, '-') || 'section'

    // Repeated headings need distinct IDs for the contents links.
    let slug = baseSlug

    //the cicle repeats while we found the slug in the set of used slug
    for (let suffix = 1; usedSlugs.has(slug); suffix++) {
      slug = `${baseSlug}-${suffix}`
    }
    usedSlugs.add(slug)

    //for the table of content
    const id = `heading-${slug}`
    heading.id = id
    heading.tabIndex = -1 //not reachable with tab
    // A Markdown link can spell the same fragment with URL-encoded characters.
    anchors.set(`#${slug}`, `#${id}`)
    anchors.set(`#${encodeURIComponent(slug)}`, `#${id}`) //encodeURIComponent('caffè') returns caff%C3%A8 so we don't have problem with special chars
    return { id, title, level: Number(heading.tagName.slice(1)) }
  })

  const repositoryLinks: RepositoryLink[] = []
  for (const link of template.content.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = link.getAttribute('href') ?? ''
    const anchor = anchors.get(href)
    const repositoryLink = file && href && !href.startsWith('#') ? resolveRepositoryLink(file, href) : null
    if (anchor) {
      link.setAttribute('href', anchor)
    } else if (repositoryLink) {
      // Keep a GitHub URL for opening in another tab. A regular click stays in the reader.
      link.dataset.repositoryLink = String(repositoryLinks.push(repositoryLink) - 1)
      link.href = repositoryLink.href
    } else if (/^https?:\/\//i.test(href)) {
      // The prefix check accepts http:// and https:// regardless of case.
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    } else if (!href.startsWith('mailto:')) {
      link.removeAttribute('href')
    }
  }

  // TODO: Render HTTPS images and resolve relative paths against the source folder
  // or the same GitHub commit as the Markdown. Fit images to the reader width and keep alt text as a fallback.
  for (const image of template.content.querySelectorAll('img')) {
    image.replaceWith(image.alt)
  }

  for (const codeBlock of template.content.querySelectorAll('pre')) {
    codeBlock.tabIndex = 0
  }

  // Give wide tables their own scroll area, including for keyboard users.
  for (const table of template.content.querySelectorAll('table')) {
    const scrollArea = document.createElement('div')
    scrollArea.className = 'table-scroll'
    scrollArea.tabIndex = 0
    scrollArea.setAttribute('role', 'region')
    scrollArea.setAttribute('aria-label', 'Markdown table')
    table.before(scrollArea)
    scrollArea.append(table)
  }

  // Mermaid replaces valid diagram fences before Shiki processes the remaining code.
  await renderMermaidDiagrams(template.content)
  await highlightCodeBlocks(template.content)
  return { html: template.innerHTML, headings, anchors, repositoryLinks }
}
