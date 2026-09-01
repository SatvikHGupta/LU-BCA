// renders the right viewer for whatever extension the current file has.
// pdf/docx/images are fetched lazily here, only when this file is opened
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { findFileByPath } from '../lib/notesLoader.js';
import PdfViewer from '../components/PdfViewer.jsx';

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'];

function useDocxHtml(file) {
  const [html, setHtml] = useState(null);

  useEffect(() => {
    if (!file || file.ext !== 'docx') return;
    let cancelled = false;
    setHtml(null);

    (async () => {
      const mammoth = await import('mammoth');
      const url = await file.loadUrl();
      const res = await fetch(url);
      const arrayBuffer = await res.arrayBuffer();
      const result = await mammoth.convertToHtml(
        { arrayBuffer },
        {
          convertImage: mammoth.images.imgElement((image) =>
            image.read('base64').then((data) => ({
              src: `data:${image.contentType};base64,${data}`,
            }))
          ),
        }
      );
      if (!cancelled) setHtml(result.value);
    })();

    return () => {
      cancelled = true;
    };
  }, [file]);

  return html;
}

// shared lazy-URL loader for anything binary: pdf, images
function useAssetUrl(file, shouldLoad) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!file || !shouldLoad) return;
    let cancelled = false;
    setUrl(null);
    file.loadUrl().then((resolved) => {
      if (!cancelled) setUrl(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [file, shouldLoad]);

  return url;
}

function downloadFile(file) {
  const filename = file.path.split('/').pop();

  if (file.content != null) {
    const blob = new Blob([file.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  file.loadUrl().then((url) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  });
}

function DownloadButton({ file }) {
  return (
    <button className="download-btn" onClick={() => downloadFile(file)}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
        <path
          d="M12 3v12m0 0-4-4m4 4 4-4M5 19h14"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Download
    </button>
  );
}

// opens the raw file in a new tab - the device's own PDF/image viewer,
// useful on mobile when the inline embed isn't enough (full pinch-zoom etc)
function OpenInNewTabButton({ url }) {
  if (!url) return null;
  return (
    <a className="open-tab-btn" href={url} target="_blank" rel="noreferrer">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
        <path
          d="M14 4h6v6M20 4 10 14M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Open
    </a>
  );
}

function ImageViewer({ url, filename }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <div className="image-viewer">
        <img src={url} alt={filename} onClick={() => setOpen(true)} />
      </div>
      {open && (
        <div className="lightbox" onClick={() => setOpen(false)}>
          <button
            className="lightbox-close"
            aria-label="Close"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            ✕
          </button>
          <img
            src={url}
            alt={filename}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

export default function NotePage() {
  const params = useParams();
  const path = '/' + params['*'];
  const file = findFileByPath(path);

  const isImage = file && IMAGE_EXTS.includes(file.ext);
  const isPdf = file?.ext === 'pdf';

  const docxHtml = useDocxHtml(file?.ext === 'docx' ? file : null);
  const assetUrl = useAssetUrl(file, isPdf || isImage);

  if (!file) {
    return (
      <div className="empty-state">
        <div className="glyph">?</div>
        <div>Couldn't find that file. It may have been moved or removed.</div>
      </div>
    );
  }

  const breadcrumb = file.path.replace('/notes/', '').replace(/\/[^/]+$/, '');
  const filename = file.path.split('/').pop();

  return (
    <div className="note-page">
      <div className="note-header">
        <div className="breadcrumb">{breadcrumb}</div>
        <div className="note-header-row">
          <h1>{filename}</h1>
          <div className="note-header-actions">
            {(isPdf || isImage) && <OpenInNewTabButton url={assetUrl} />}
            <DownloadButton file={file} />
          </div>
        </div>
      </div>

      <div className="note-content">
        {file.ext === 'md' && (
          <div className="note-body">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight]}
            >
              {file.content}
            </ReactMarkdown>
          </div>
        )}

        {file.ext === 'txt' && (
          <div className="note-body txt">{file.content}</div>
        )}

        {isPdf &&
          (assetUrl ? (
            <PdfViewer url={assetUrl} filename={filename} />
          ) : (
            <div className="loading-state">Loading PDF...</div>
          ))}

        {isImage &&
          (assetUrl ? (
            <ImageViewer url={assetUrl} filename={filename} />
          ) : (
            <div className="loading-state">Loading image...</div>
          ))}

        {file.ext === 'docx' &&
          (docxHtml ? (
            <div
              className="note-body docx"
              dangerouslySetInnerHTML={{ __html: docxHtml }}
            />
          ) : (
            <div className="loading-state">Converting document...</div>
          ))}
      </div>
    </div>
  );
}
