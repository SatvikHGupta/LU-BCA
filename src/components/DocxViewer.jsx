// renders an actual docx layout (fonts, table shading, page breaks) instead
// of the old mammoth-based plain-text dump. docx-preview builds real DOM
// nodes itself (no innerHTML/dangerouslySetInnerHTML involved), so unlike
// the old approach there's no raw-HTML injection risk from document content.
import { useEffect, useRef, useState } from 'react';

export default function DocxViewer({ file }) {
  const containerRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setStatus('loading');

    (async () => {
      try {
        const [{ renderAsync }, url] = await Promise.all([
          import('docx-preview'),
          file.loadUrl(),
        ]);
        const res = await fetch(url);
        const blob = await res.blob();
        if (cancelled || !containerRef.current) return;

        containerRef.current.innerHTML = '';
        await renderAsync(blob, containerRef.current, undefined, {
          className: 'docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          experimental: true, // tab stop calculation
          useBase64URL: true, // avoids manual object-URL cleanup for embedded images/fonts
        });

        if (!cancelled) setStatus('ready');
      } catch (err) {
        console.error('docx render failed', err);
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file]);

  return (
    <div className="docx-viewer">
      {status === 'loading' && (
        <div className="loading-state">Rendering document...</div>
      )}
      {status === 'error' && (
        <div className="loading-state">
          Couldn't render this document inline - try downloading it instead.
        </div>
      )}
      <div
        className="docx-render-target"
        ref={containerRef}
        style={{ display: status === 'ready' ? 'block' : 'none' }}
      />
    </div>
  );
}
