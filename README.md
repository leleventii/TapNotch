# TapNotch

**Read the repo.**

TapNotch is a mobile-first reader for GitHub documentation and code. On a phone, working through a guide often means jumping between files and scrolling sideways through code blocks. TapNotch gives you a place to sit down and read.

The name comes from the thumb notch on the edge of a reference book. In TapNotch, the notch will open the table of contents with a tap. A folded page corner will mark where you want to come back.

## First milestone · v0.1 First Reader

TapNotch is in early development. The first release starts with a Markdown file on your device. You’ll be able to open it, jump between headings, follow links, and read highlighted code blocks on a small screen. It’ll support light and dark modes.

## Where it’s going

- **Read from GitHub.** Open a public repository and browse its README and Markdown guides.
- **Follow a reading path.** Maintainers can optionally add a `reader.yaml` manifest to define chapters and their order. TapNotch will use the repository’s existing Markdown when there’s no manifest.
- **Pick up where you left off.** Save reading progress and bookmarks on your device, then keep reading offline once content has been downloaded.

## Contributing

If you’ve tried to read a project’s docs on your phone and got stuck, open an issue with the repository or page you were reading and what made it awkward.

Send changes from a work branch through a pull request. Keep each PR small and describe how you verified it. The same flow applies to code, documentation, and CI workflows. The required checks must pass before merging into `main`.

## License

TapNotch will be released under the [MIT License](https://opensource.org/license/mit).