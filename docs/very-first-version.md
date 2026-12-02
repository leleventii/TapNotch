# First version of TapNotch

The first version lets you open a Markdown file from your device and read it
on a small screen. You can jump between sections, scroll wide code blocks,
and switch between light and dark mode. TapNotch remembers your theme choice.

## Try it locally

From the repository root, run:

```sh
npm ci
npm run dev
```

Choose **Open file** and select this file. Open **Contents** and jump to
a section. Then try the [How it works](#how-it-works) link in this sentence.
Both should take you to the same heading. **Back to start** returns you to
the file picker screen.

## How it works

The browser reads the selected file on your device. TapNotch uses
[Micromark](https://github.com/micromark/micromark) to convert the Markdown
into HTML. It then finds the headings, gives each one a unique ID, and
uses those IDs to build the table of contents and resolve links within
the document.

## Scope of this version

TapNotch opens one Markdown or source file at a time. Markdown image references show their
alt text. Rendering relative images is a follow-up that needs access
to the source folder or to the same GitHub commit as the document.
