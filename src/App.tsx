import { useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { renderMarkdown } from './markdown'
import example from './reader-example.md?raw'
import './App.css'

type ReaderDocument = { name: string } & ReturnType<typeof renderMarkdown>

function initialTheme() {
  try {
    return window.localStorage.getItem('tapnotch-theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function App() {
  const [readerDocument, setReaderDocument] = useState<ReaderDocument | null>(null)
  const [theme, setTheme] = useState(initialTheme)
  const [contentsOpen, setContentsOpen] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const mainView = useRef<HTMLElement>(null)
  const readVersion = useRef(0)
  const themeAction = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'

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
    setReaderDocument(nextDocument)
    setContentsOpen(false)
    setError('')

    // Section links belong to the document we just left.
    if (window.location.hash.startsWith('#heading-')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    mainView.current?.focus({ preventScroll: true })
  }

  async function openMarkdown(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    // Clearing the picker lets the same file trigger another change event.
    event.currentTarget.value = ''
    if (!file) return

    const read = ++readVersion.current
    setError('')

    try {
      const markdown = await file.text()
      if (read !== readVersion.current) return

      showDocument({ name: file.name, ...renderMarkdown(markdown) })
    } catch {
      if (read === readVersion.current) setError('Could not open this file. Try another Markdown file.')
    }
  }

  const openButton = (
    <button className="open-file" type="button" onClick={() => fileInput.current?.click()}>
      Open Markdown
    </button>
  )
  const errorMessage = error && <p className="file-error" role="alert">{error}</p>

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-inner">
          <span className="wordmark-notch" aria-hidden="true" />
          <span className="wordmark">TapNotch</span>
          {readerDocument && openButton}
          <button
            className="theme-toggle"
            type="button"
            aria-label={themeAction}
            title={themeAction}
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
          >
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
          </button>
          <input ref={fileInput} type="file" accept=".md,.markdown,text/markdown" onChange={openMarkdown} hidden />
        </div>
      </header>

      <main
        ref={mainView}
        className={readerDocument ? 'reader' : 'start-view'}
        tabIndex={-1}
        aria-label={readerDocument ? 'Markdown reader' : 'Start'}
      >
        {readerDocument ? (
          <>
            <article className="page" aria-label={readerDocument.name}>
              <button className="back-to-start" type="button" onClick={() => showDocument(null)}>
                <span aria-hidden="true">←</span> Back to start
              </button>
              {errorMessage}
              {readerDocument.html ? (
                <div className="document-body" dangerouslySetInnerHTML={{ __html: readerDocument.html }} />
              ) : (
                <p>This file is empty.</p>
              )}
            </article>

            {readerDocument.headings.length > 0 && (
              <aside className="contents" data-open={contentsOpen}>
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
                    {readerDocument.headings.map(({ id, title, level }) => (
                      <li key={id} className={level > 2 ? 'nested-heading' : undefined}>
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
            <h1>Read the repo<span>.</span></h1>
            <div className="start-actions">
              {openButton}
              <button
                className="try-example"
                type="button"
                onClick={() => showDocument({ name: 'Example document', ...renderMarkdown(example) })}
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

export default App
