import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { renderMarkdown } from './markdown'
import { readSourceFile, renderSource } from './source'
import example from './reader-example.md?raw'
import './App.css'

const MAX_MARKDOWN_SIZE_KIB = 512
// Keep wrapping on by default for phones in either orientation.
const MOBILE_READER_QUERY = '(max-width: 44rem), (orientation: landscape) and (max-width: 64rem) and (max-height: 34rem)'

// Checking kind tells TypeScript which fields are available for the open file.
type ReaderDocument = ({ kind: 'markdown'; name: string } & Awaited<ReturnType<typeof renderMarkdown>>)
  | Awaited<ReturnType<typeof renderSource>>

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
  const fileInput = useRef<HTMLInputElement>(null)
  const mainView = useRef<HTMLElement>(null)
  const readVersion = useRef(0)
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
  
  function showDocument(nextDocument: ReaderDocument | null) {
    // Ignore any file read that finishes after navigation.
    readVersion.current++
    
     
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
    if (file) void openDocument(file.name, file)
  }

  async function openDocument(name: string, content: File | string) {
    const read = ++readVersion.current
    const file = typeof content === 'string' ? null : content
    const isMarkdown = !file || file.type === 'text/markdown' || /\.(md|markdown)$/i.test(name)
    if (isMarkdown && file && file.size > MAX_MARKDOWN_SIZE_KIB * 1024) {
      setError(`This Markdown file is too large. The limit is ${MAX_MARKDOWN_SIZE_KIB} KiB.`)
      return
    }
    setError('')

    try {
      const text = typeof content === 'string' ? content : await (isMarkdown ? content.text() : readSourceFile(content))
      if (read !== readVersion.current) return

      const nextDocument: ReaderDocument = isMarkdown
        ? { kind: 'markdown', name, ...await renderMarkdown(text) }
        : await renderSource(file, text)
      if (read === readVersion.current) showDocument(nextDocument)
    } catch {
      if (read === readVersion.current) {
        setError(isMarkdown ? 'Could not open this Markdown file.' : 'Could not open this file as UTF-8 or UTF-16 text.')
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
          {/* Curly braces let you use JavaScript in JSX. With &&, the button appears here only when a document is open. */}
          {readerDocument && openButton}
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
        {/* This ternary shows the reader when a document is open and the home page otherwise. */}
        {readerDocument ? (
          <>
            <article
              className={readerDocument.kind === 'source' ? 'page source-page' : 'page'}
              aria-label={readerDocument.name}
              data-wrap={readerDocument.kind === 'source' ? wrapLines : undefined}
            >
              {/* Passing null to showDocument resets readerDocument to its initial value and brings back the home page. */}
              <button className="back-to-start" type="button" onClick={() => showDocument(null)}>
                <span aria-hidden="true">←</span> Back to start
              </button>
              {/* Show the error paragraph here when there is a message. */}
              {errorMessage}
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
                <div className="document-body" dangerouslySetInnerHTML={{ __html: readerDocument.html }} />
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
        ) : (
          <>
            {/* The home page reuses openButton and the error message defined above. */}
            <h1>Read the repo<span>.</span></h1>
            <div className="start-actions">
              {openButton}
              {/* The bundled example uses the same rendering path as a selected file. */}
              <button
                className="try-example"
                type="button"
                onClick={() => void openDocument('Example document', example)}
              >
                Try an example
              </button>
            </div>
            {errorMessage}
          </>
        )}
      </main>
    </>
  )
}

// main.tsx imports this component to render it on the page.
export default App
