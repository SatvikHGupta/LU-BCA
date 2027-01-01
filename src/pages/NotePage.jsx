import ShareButton from '../components/ShareButton.jsx';
// renders the right viewer for whatever extension the current file has.
// content/url and heavy viewer bundles are fetched lazily only when opened
import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import BreadcrumbNav from '../components/BreadcrumbNav.jsx';
import {
  findFileByPath,
  getCachedText,
  getNodeAncestors,
  notePathnameToFilePath,
} from '../lib/notesLoader.js';
import { getFileAccent } from '../lib/themeAccents.js';

const MarkdownViewer = lazy(() => import('../components/MarkdownViewer.jsx'));
const PdfViewer = lazy(() => import('../components/PdfViewer.jsx'));
const DocxViewer = lazy(() => import('../components/DocxViewer.jsx'));

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']);

// lazy content loader with synchronous cache hit + AbortController on rapid switching
function useTextContent(file, shouldLoad) {
  const cached = file && shouldLoad ? getCachedText(file.path) : null;
  const [loaded, setLoaded] = useState({ path: null, text: null });

  useEffect(() => {
    if (!file || !shouldLoad || !file.loadContent) return;
    if (getCachedText(file.path) !== null) return;

    const controller = new AbortController();
    let cancelled = false;
    file
      .loadContent(controller.signal)
      .then((resolved) => {
        if (!cancelled) setLoaded({ path: file.path, text: resolved });
      })
      .catch((err) => {
        if (!cancelled && err?.name !== 'AbortError') {
          setLoaded({ path: file.path, text: '' });
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [file, shouldLoad]);

  if (!file || !shouldLoad) return null;
  if (cached !== null) return cached;
  return loaded.path === file.path ? loaded.text : null;
}

function triggerBrowserDownload(url, filename, revokeAfter) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (revokeAfter) {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

async function downloadFile(file) {
  // Always download using only the original uploaded filename, never folder prefixes or build hashes
  const filename = file.path.split('/').pop();

  try {
    if (file.loadContent) {
      const content = await file.loadContent();
      const mimeType =
        file.ext === 'md'
          ? 'text/markdown;charset=utf-8'
          : 'text/plain;charset=utf-8';
      const blob = new Blob([content], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      triggerBrowserDownload(blobUrl, filename, true);
      return;
    }

    if (file.loadUrl) {
      const url = await file.loadUrl();
      triggerBrowserDownload(url, filename, false);
    }
  } catch (err) {
    console.error('Download failed', err);
  }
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
      <button
        type="button"
        className="image-viewer"
        onClick={() => setOpen(true)}
        aria-label={`View ${filename} full size`}
      >
        <img src={url} alt={filename} />
      </button>
      {open && (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- decorative backdrop, Escape above is the real keyboard path
        <div
          className="lightbox"
          onClick={(e) => {
            // only the backdrop itself closes it - clicking the image
            // shouldn't, and this way the image needs no handler of its own
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <button
            className="lightbox-close"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            ✕
          </button>
          <img src={url} alt={filename} />
        </div>
      )}
    </>
  );
}

export default function NotePage() {
  const location = useLocation();
  const path = notePathnameToFilePath(location.pathname);
  const file = findFileByPath(path);

  const isMd = file?.ext === 'md';
  const isTxt = file?.ext === 'txt';
  const isImage = Boolean(file && IMAGE_EXTS.has(file.ext));
  const isPdf = file?.ext === 'pdf';
  const isDocx = file?.ext === 'docx';

  const assetUrl = file && (isPdf || isImage) ? file.assetUrl : null;
  const textContent = useTextContent(file, isMd || isTxt);

  if (!file) {
    return (
      <div className="empty-state">
        <div className="glyph">?</div>
        <div>Couldn&apos;t find that file or folder. It may have been moved or removed.</div>
        <Link to="/" className="explorer-back-btn">
          ← Back to Streams
        </Link>
      </div>
    );
  }

  const ancestors = file.parent ? getNodeAncestors(file.parent) : [];
  const parentRoute = file.parent?.route || '/';
  const parentLabel = file.parent?.name || 'Streams';
  const filename = file.path.split('/').pop();
  const extAccent = getFileAccent(file.ext);

  return (
    <div className={`note-page${isPdf || isDocx ? ' note-page--viewport' : ''}`}>
      <div className="note-header">
        <div className="note-header-nav">
          <BreadcrumbNav
            ancestors={ancestors}
            backTo={parentRoute}
            backLabel={parentLabel}
          />
        </div>
        <div className="note-header-heading">
          <h1 className="note-header-title" title={filename}>
            {file.title}
          </h1>
          <span
            className="note-ext-pill"
            style={{
              '--pill-accent': extAccent.hex,
              '--pill-rgb': extAccent.rgb,
            }}
          >
            {file.ext}
          </span>
        </div>
        <div className="note-header-actions">
          {(isPdf || isImage) && <OpenInNewTabButton url={assetUrl} />}
          <ShareButton title={filename} />
          <DownloadButton file={file} />
        </div>
      </div>

      <div className="note-content">
        {isMd &&
          (textContent !== null ? (
            <Suspense fallback={<div className="loading-state">Loading note...</div>}>
              <MarkdownViewer key={file.path} content={textContent} />
            </Suspense>
          ) : (
            <div className="loading-state">Loading note...</div>
          ))}

        {isTxt &&
          (textContent !== null ? (
            <div className="note-body txt">{textContent}</div>
          ) : (
            <div className="loading-state">Loading note...</div>
          ))}

        {isPdf &&
          (assetUrl ? (
            <Suspense fallback={<div className="loading-state">Loading PDF...</div>}>
              <PdfViewer key={file.path} url={assetUrl} filename={filename} />
            </Suspense>
          ) : (
            <div className="loading-state">Loading PDF...</div>
          ))}

        {isImage &&
          (assetUrl ? (
            <ImageViewer key={file.path} url={assetUrl} filename={filename} />
          ) : (
            <div className="loading-state">Loading image...</div>
          ))}

        {isDocx && (
          <Suspense fallback={<div className="loading-state">Rendering document...</div>}>
            <DocxViewer key={file.path} file={file} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
