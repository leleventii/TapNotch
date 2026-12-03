# TapNotch

**Read the repo.**

TapNotch is a mobile-first reader for GitHub documentation and code. On a phone, working through a guide often means jumping between files and scrolling sideways through code blocks. TapNotch gives you a place to sit down and read.

The name comes from the thumb notch on the edge of a reference book. In TapNotch, the notch will open the table of contents with a tap. A folded page corner will mark where you want to come back.

## First milestone · v0.1 First Reader

TapNotch is in early development. The first release opens local Markdown and source files. You can jump between Markdown headings, follow links, and read highlighted code on a small screen in light or dark mode.

## Browse a public GitHub repository

Paste a URL such as `https://github.com/leleventii/TapNotch` and select **Browse repository**. TapNotch opens the default branch. Select a folder to explore it or a file to open it in the reader.

Markdown links to files in the same repository open in the reader. A link to a heading jumps to that section. Mermaid fences render as diagrams, with the original code visible when a diagram cannot render.

The browser reads public files directly from GitHub without signing in. GitHub allows 60 unauthenticated API requests per hour per IP. TapNotch reuses visited folder listings for the current repository. Markdown previews are limited to 512 KiB and source previews to 1 MiB. Binary files are unsupported.

## Where it’s going

- **Follow a reading path.** Maintainers can optionally add a `reader.yaml` manifest to define chapters and their order. TapNotch will use the repository’s existing Markdown when there’s no manifest.
- **Pick up where you left off.** Save reading progress and bookmarks on your device, then keep reading offline once content has been downloaded.

## Contributing

If you’ve tried to read a project’s docs on your phone and got stuck, open an issue with the repository or page you were reading and what made it awkward.

Send changes from a work branch through a pull request. Keep each PR small and describe how you verified it. The same flow applies to code, documentation, and CI workflows. The required checks must pass before merging into `main`.

## License

TapNotch is licensed under the [MIT License](LICENSE).
