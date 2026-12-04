import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent } from 'react'
import { downloadFile } from './github'
import type { RemoteFile } from './github'
import { renderMarkdown } from './markdown'
import { isMarkdownFile, MAX_MARKDOWN_SIZE_KIB, readSourceFile, renderSource } from './source'
import RepositoryBrowser from './RepositoryBrowser'
import example from './reader-example.md?raw'
import './App.css'

// Keep wrapping on by default for phones in either orientation.
const MOBILE_READER_QUERY = '(max-width: 44rem), (orientation: landscape) and (max-width: 64rem) and (max-height: 34rem)'

// Checking kind tells TypeScript which fields are available for the open file.
type ReaderDocument = (
  ({ kind: 'markdown'; name: string } & Awaited<ReturnType<typeof renderMarkdown>>)
  | Awaited<ReturnType<typeof renderSource>>
) & { fromRepository: boolean; sectionId?: string }

//this function try to found the theme previosly saved in localstorage
function initialTheme() {
  try {
    return window.localStorage.getItem('tapnotch-theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function App() {
  //readerDocument is the current value and setReaderDocument is the function that
  //can ask react to reload the value and render the new component
  //the value can be ReaderDocument and null
  const [readerDocument, setReaderDocument] = useState<ReaderDocument | null>(null)
  const [theme, setTheme] = useState(initialTheme)
  const [contentsOpen, setContentsOpen] = useState(false)
  const [wrapPreference, setWrapPreference] = useState<boolean | null>(null)
  const [narrowReader, setNarrowReader] = useState(() => window.matchMedia(MOBILE_READER_QUERY).matches)
  const [error, setError] = useState('')
  const [followingLink, setFollowingLink] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const mainView = useRef<HTMLElement>(null)
  const readVersion = useRef(0)
  const linkedFileRequest = useRef<AbortController | null>(null)
  const themeAction = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  // Follow the viewport until the reader chooses a wrap mode.
  const wrapLines = wrapPreference ?? narrowReader

  useEffect(() => {
    const query = window.matchMedia(MOBILE_READER_QUERY)
    const update = () => setNarrowReader(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  //thif function is trying to save the theme in the localStorage
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem('tapnotch-theme', theme)
    } catch {
      // The selected theme still works for the current page if storage is unavailable.
    }
  }, [theme])

  useLayoutEffect(() => {
    const section = readerDocument?.sectionId && document.getElementById(readerDocument.sectionId)
    if (section) {
      // The destination heading is only available after React commits the new document.
      window.history.replaceState(window.history.state, '', `#${section.id}`)
      section.focus({ preventScroll: true })
      section.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }, [readerDocument])
  
  function showDocument(nextDocument: ReaderDocument | null) {
    // Ignore any file read that finishes after navigation.
    readVersion.current++
    linkedFileRequest.current?.abort()
    setFollowingLink(false)
    
     
    setReaderDocument(nextDocument) //if we actually have a  new document 
    setContentsOpen(false) //for the mobile table of contents stretched version
    setError('') //if there was an error

    // Section links belong to the document we just left.
    if (window.location.hash.startsWith('#heading-')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    mainView.current?.focus({ preventScroll: true })
  }

  function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    // Clearing the picker lets the same file trigger another change event.
    event.currentTarget.value = ''
    if (file) {
      linkedFileRequest.current?.abort()
      setFollowingLink(false)
      void openDocument(file.name, file)
    }
  }

  async function openDocument(name: string, content: File | string | RemoteFile) {
    const read = ++readVersion.current
    const remote = typeof content !== 'string' && 'load' in content
    const isCurrent = () => read === readVersion.current && (!remote || !content.signal.aborted)
    setError('')

    // Both local and GitHub files use the same renderer. GitHub files are read
    // with strict text decoding so binaries never reach either renderer.
    const loaded = remote ? await content.load : content
    const file = typeof loaded === 'string' ? null : loaded
    if (!isCurrent()) return
    const isMarkdown = !file || file.type === 'text/markdown' || isMarkdownFile(name)
    if (isMarkdown && file && file.size > MAX_MARKDOWN_SIZE_KIB * 1024) {
      setError(`This Markdown file is too large. The limit is ${MAX_MARKDOWN_SIZE_KIB} KiB.`)
      return
    }

    try {
      const text = typeof loaded === 'string' ? loaded : await (isMarkdown && !remote ? loaded.text() : readSourceFile(loaded))
      if (!isCurrent()) return

      const nextDocument = isMarkdown
        ? { kind: 'markdown' as const, name, ...await renderMarkdown(text, remote ? content.location : undefined) }
        : await renderSource(file, text)
      if (isCurrent()) {
        const sectionId = remote && content.fragment && nextDocument.kind === 'markdown'
          ? nextDocument.anchors.get(content.fragment)?.slice(1)
          : undefined
        showDocument({ ...nextDocument, fromRepository: remote, sectionId })
        return true
      }
    } catch {
      if (isCurrent()) {
        if (remote) throw new Error('Could not preview this file as UTF-8 or UTF-16 text.')
        setError(isMarkdown ? 'Could not open this Markdown file.' : 'Could not open this file as UTF-8 or UTF-16 text.')
      }
    }
  }

  async function followRepositoryLink(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || readerDocument?.kind !== 'markdown' ||
        !(event.target instanceof Element)) return

    const anchor = event.target.closest<HTMLAnchorElement>('a[data-repository-link]')
    if (!anchor) return
    const link = readerDocument.repositoryLinks[Number(anchor.dataset.repositoryLink)]
    if (!link) return

    event.preventDefault()
    linkedFileRequest.current?.abort()
    const request = new AbortController()
    linkedFileRequest.current = request
    const { signal } = request
    setFollowingLink(true)
    try {
      await openDocument(link.path[link.path.length - 1], {
        location: link,
        fragment: link.fragment,
        load: downloadFile(link, signal),
        signal,
      })
    } catch (error) {
      if (!signal.aborted) {
        setError(error instanceof Error && !(error instanceof TypeError) ? error.message : 'Could not reach GitHub. Try again.')
      }
    } finally {
      if (linkedFileRequest.current === request) {
        linkedFileRequest.current = null
        setFollowingLink(false)
      }
    }
  }

  const openButton = (
    <button className="open-file" type="button" onClick={() => fileInput.current?.click()}>
      Open file
    </button>
  )
  const errorMessage = error && <p className="file-error" role="alert">{error}</p>

  // App returns JSX. The <>...</> fragment groups header and main without adding a div to the page.
  return (
    <>
      <header className="top-bar">
        {/* JSX uses className to set the CSS class you would write with class in HTML. */}
        <div className="top-bar-inner">
          {/* aria-hidden hides the decorative symbol from screen readers. */}
          <span className="wordmark-notch" aria-hidden="true" />
          <span className="wordmark">TapNotch</span>
          <div className="header-open" data-reading={readerDocument !== null}>{openButton}</div>
          {/* onClick receives a function to run when clicked. The function passed to setTheme picks the next theme from the previous one. */}
          <button
            className="theme-toggle"
            type="button"
            aria-label={themeAction}
            title={themeAction}
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
          >
            {/* The ternary condition ? A : B picks the icon. The button's aria-label describes what clicking it does. */}
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
          </button>
          {/* ref makes the hidden input available as fileInput.current. The button opens its file picker, and onChange handles the selection. */}
          <input ref={fileInput} type="file" onChange={openFile} hidden />
        </div>
      </header>

      {/* ref lets showDocument focus main. tabIndex={-1} keeps it out of the regular Tab order. */}
      <main
        ref={mainView}
        className={readerDocument ? 'reader' : 'start-view'}
        tabIndex={-1}
        aria-label={readerDocument ? 'File reader' : 'Start'}
      >
        {readerDocument && (
          <>
            <article
              className={readerDocument.kind === 'source' ? 'page source-page' : 'page'}
              aria-label={readerDocument.name}
              data-wrap={readerDocument.kind === 'source' ? wrapLines : undefined}
            >
              {/* Closing the file reveals the start view and its cached repository folder. */}
              <button className="back-to-start" type="button" onClick={() => showDocument(null)}>
                <span aria-hidden="true">←</span> {readerDocument.fromRepository ? 'Back to repository' : 'Back to start'}
              </button>
              {/* Show the error paragraph here when there is a message. */}
              {errorMessage}
              {followingLink && <p className="repository-status" role="status">Opening linked file…</p>}
              {readerDocument.kind === 'source' && (
                <div className="source-heading">
                  <h1 className="source-name">{readerDocument.name}</h1>
                  {readerDocument.text && (
                    <button
                      className="wrap-toggle"
                      type="button"
                      aria-pressed={wrapLines}
                      onClick={() => setWrapPreference((current) => !(current ?? narrowReader))}
                    >
                      Wrap lines
                    </button>
                  )}
                </div>
              )}
              {readerDocument.kind === 'source' && readerDocument.text && (
                <p className="source-rotate-hint">Rotate your phone for a wider code view.</p>
              )}
              {/* Insert the HTML produced by Micromark or Shiki. For plain source,
                  React renders the original string as text inside <pre><code>. */}
              {readerDocument.html ? (
                <div
                  className="document-body"
                  onClick={followRepositoryLink}
                  dangerouslySetInnerHTML={{ __html: readerDocument.html }}
                />
              ) : readerDocument.kind === 'source' && readerDocument.text ? (
                <div className="document-body">
                  <pre tabIndex={0}><code>{readerDocument.text}</code></pre>
                </div>
              ) : (
                <p>This file is empty.</p>
              )}
            </article>

            {/* Render the table of contents only when the document has headings. */}
            {readerDocument.kind === 'markdown' && readerDocument.headings.length > 0 && (
              <aside className="contents" data-open={contentsOpen}>
                {/* CSS uses data-open, and aria-expanded tells screen readers whether the panel is open.
                    On click, !open flips the previous value between true and false. */}
                <button
                  className="contents-toggle"
                  type="button"
                  aria-expanded={contentsOpen}
                  aria-controls="document-contents"
                  onClick={() => setContentsOpen((open) => !open)}
                >
                  Contents <span aria-hidden="true">{contentsOpen ? '−' : '+'}</span>
                </button>
                <nav id="document-contents" className="contents-panel" aria-label="Document contents">
                  <p className="contents-heading" aria-hidden="true">Contents</p>
                  <ul>
                    {/* map creates one <li> per heading. The braces in ({ id, title, level }) extract the heading's fields.
                        key helps React identify each item when the list changes. */}
                    {readerDocument.headings.map(({ id, title, level }) => (
                      <li key={id} data-level={level} className={level > 2 ? 'nested-heading' : undefined}>
                        {/* The link jumps to the heading with that ID. Clicking it also closes the table of contents on mobile. */}
                        <a href={`#${id}`} onClick={() => setContentsOpen(false)}>{title}</a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </aside>
            )}
          </>
        )}
        {/* Keeping this view mounted preserves the folder when returning from a file. */}
        <div className="start-screen" hidden={readerDocument !== null}>
          <div className="start-intro">
            <h1>Read the repo<span>.</span></h1>
            <p>A reader for Markdown and source code.</p>
          </div>
          {readerDocument === null && errorMessage}
          <RepositoryBrowser visible={readerDocument === null} onOpenFile={openDocument}>
            {openButton}
            <button
              className="try-example"
              type="button"
              onClick={() => void openDocument('Example document', example)}
            >
              Try an example
            </button>
          </RepositoryBrowser>
        </div>
      </main>
    </>
  )
}

// main.tsx imports this component to render it on the page.
export default App
