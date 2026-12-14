export function preloadNotePage() {
  return import('../pages/NotePage.jsx');
}

export function preloadViewerForExt(ext) {
  if (ext === 'md') return import('../components/MarkdownViewer.jsx');
  if (ext === 'pdf') {
    return Promise.all([
      import('../components/PdfViewer.jsx'),
      import('pdfjs-dist'),
    ]);
  }
  if (ext === 'docx') {
    return Promise.all([
      import('../components/DocxViewer.jsx'),
      import('docx-preview'),
    ]);
  }
  return Promise.resolve();
}

export function preloadNote(file) {
  if (!file) return;
  preloadNotePage();
  preloadViewerForExt(file.ext);
  if (file.loadContent) {
    file.loadContent().catch(() => {});
  }
}
