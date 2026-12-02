import { micromark } from 'micromark'
import { gfmTable, gfmTableHtml } from 'micromark-extension-gfm-table'
import { highlightMark, highlightMarkHtml } from 'micromark-extension-highlight-mark'
import { highlightCodeBlocks } from './syntax-highlight'

export async function renderMarkdown(markdown: string) {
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

  // A single imported file has no base directory for neighbouring assets.
  for (const link of template.content.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    //so for each link found we extract the href if is not null otherwise we set href ''
    const href = link.getAttribute('href') ?? ''
    const anchor = anchors.get(href) 
    
    //now if the href is anchor we set the right object to link otherwhise we use the link
    if (anchor) {
      link.setAttribute('href', anchor)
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

  // Wait for any required code grammars before serializing the document for React.
  await highlightCodeBlocks(template.content)
  return { html: template.innerHTML, headings }
}
