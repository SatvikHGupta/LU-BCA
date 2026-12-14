# Notes Viewer

A self-updating notes browser. Drop files into `/notes`, the sidebar and
search rebuild themselves on the next build - no code changes, ever, for
normal day-to-day adding/removing of notes.

## Adding notes

Put files anywhere under `/notes`, following this shape:

```
notes/
  BCA Core/
    Semester 1/
      Notes/
        OS/
          01-introduction.md
          02-scheduling.docx
        DBMS/
          01-normalization.txt
      PYQs/
        2023-midsem.pdf
        2024-endsem.pdf
    Semester 2/
      ...
  BCA AI & ML/
    Semester 1/
      ...
```

Rules that matter:

- Supported extensions: `.md`, `.txt`, `.pdf`, `.docx`, and images
  (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`). Anything else is
  ignored by the loader.
- Prefix files with numbers (`01-`, `02-`) to control sidebar order within
  a folder - otherwise it's alphabetical.
- Folder depth is not hardcoded. `notes/` and `pyqs/` are just convention;
  you can nest subjects under them or not, add a third level, whatever -
  the sidebar and router follow whatever structure exists.
- Whatever a file or folder is named on disk is exactly what shows up in
  the sidebar and page title, extension aside - no auto-formatting,
  no title-casing. Rename the file/folder to change what's displayed.

## Removing notes

Delete the file (or folder) and push. It disappears from the sidebar and
search on the next build. There's no separate registry to keep in sync.

## Local dev

```
npm install
npm run dev
```

## Deploying to Vercel

1. Push this repo to GitHub.
2. Import it in Vercel - it auto-detects Vite, no config needed beyond
   what's already in `vercel.json` (handles client-side routing so
   refreshing a deep link doesn't 404).
3. Every future `git push` that adds/removes files under `/notes`
   redeploys automatically with the updated sidebar and search index.

## Other features

- **Download** - every note page has a download button that pulls the
  original file exactly as it sits in `/notes` (source markdown/text, or
  the original PDF/DOCX/image).
- **Images** - png/jpg/jpeg/gif/webp/svg render inline with a click-to-zoom
  lightbox (Esc or click-outside to close).
- **Light/dark mode** - toggle in the sidebar header, remembered across
  visits, defaults to your system preference on first load.
- **Docx rendering** - converted to formatted HTML in-browser (headings,
  bold/italic, lists, embedded images), not just dumped as plain text.
- **Code blocks in markdown** - syntax-highlighted, colors matched to
  whichever theme is active.
- **Mobile** - sidebar becomes a slide-in drawer with a backdrop, opened
  via a hamburger button in a top bar; closes automatically on navigation
  and respects safe-area insets on notched devices.

