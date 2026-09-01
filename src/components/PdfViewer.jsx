// Custom PDF viewer, replaces the native browser <iframe> embed.
//
// Why: mobile browsers' built-in PDF viewer inside an iframe renders the
// page at its native size, not scaled to the container - so on a phone
// you get tiny text and constant horizontal scrolling. Rendering pages
// ourselves with pdf.js means we control the width (always fits the
// screen), zoom, and can render lazily so long documents stay fast.
import { useCallback, useEffect, useRef, useState } from 'react';

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
const DEFAULT_ZOOM_INDEX = 2; // 1.0 = fit the container width

function clampZoomIndex(i) {
  return Math.min(Math.max(i, 0), ZOOM_STEPS.length - 1);
}

// one page: only renders once scrolled near the viewport, and
// re-renders (at full crispness) whenever the zoom level changes
function PdfPage({ pdf, pageNumber, containerWidth, zoom, onVisible }) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [aspect, setAspect] = useState(1.414); // A4-ish guess until known

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            onVisible(pageNumber);
          }
        });
      },
      { rootMargin: '700px 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNumber, onVisible]);

  useEffect(() => {
    if (!inView || !pdf || containerWidth <= 0) return;
    let cancelled = false;

    (async () => {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1 });
      setAspect(baseViewport.height / baseViewport.width);

      const cssWidth = containerWidth * zoom;
      const scale = cssWidth / baseViewport.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const viewport = page.getViewport({ scale: scale * dpr });

      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssWidth * (viewport.height / viewport.width)}px`;

      renderTaskRef.current?.cancel();
      const task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
      renderTaskRef.current = task;

      try {
        await task.promise;
        if (!cancelled) setRendered(true);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') throw err;
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [inView, pdf, pageNumber, containerWidth, zoom]);

  return (
    <div
      ref={wrapperRef}
      className="pdf-page"
      style={{ width: containerWidth * zoom, aspectRatio: `1 / ${aspect}` }}
    >
      {!rendered && <div className="pdf-page-skeleton" />}
      <canvas ref={canvasRef} style={{ display: rendered ? 'block' : 'none' }} />
    </div>
  );
}

export default function PdfViewer({ url, filename }) {
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [containerWidth, setContainerWidth] = useState(0);

  const scrollRef = useRef(null);
  const pagesRef = useRef(null);
  const pinchRef = useRef(null);

  // load pdf.js itself only when a pdf is actually opened, not upfront
  useEffect(() => {
    let cancelled = false;
    setPdf(null);
    setError(null);
    setNumPages(0);
    setCurrentPage(1);
    setZoomIndex(DEFAULT_ZOOM_INDEX);

    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');

        // the canonical Vite pattern for referencing a dependency's own
        // asset - resolved and emitted at build time, and the most
        // reliable way to point pdf.js at its worker across bundlers
        const workerUrl = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString();
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

        let doc;
        try {
          doc = await pdfjsLib.getDocument({ url }).promise;
        } catch (workerErr) {
          // the worker can fail to spin up for reasons outside our
          // control (module workers unsupported on an older browser,
          // a host serving .mjs with the wrong content-type, etc) -
          // fall back to parsing on the main thread, which is slower
          // but doesn't depend on Worker support at all
          console.warn('pdf.js: worker failed, retrying without it', workerErr);
          doc = await pdfjsLib.getDocument({ url, disableWorker: true }).promise;
        }

        if (cancelled) return;
        setPdf(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        console.error('pdf.js: failed to load document', err);
        if (!cancelled) setError(err?.message || 'Unknown error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth - 24);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handlePageVisible = useCallback((pageNumber) => {
    setCurrentPage((prev) => (pageNumber !== prev ? pageNumber : prev));
  }, []);

  // pinch-to-zoom: live CSS scale while fingers move (cheap, instant),
  // snap to a real zoom step and re-render crisply once they lift
  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchRef.current = {
        startDist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        startZoom: ZOOM_STEPS[zoomIndex],
      };
    }
  };

  const onTouchMove = (e) => {
    if (e.touches.length === 2 && pinchRef.current && pagesRef.current) {
      const [a, b] = e.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const live = Math.min(
        Math.max((pinchRef.current.startZoom * dist) / pinchRef.current.startDist, 0.4),
        3
      );
      pagesRef.current.style.transform = `scale(${live / ZOOM_STEPS[zoomIndex]})`;
      pagesRef.current.dataset.liveZoom = live;
    }
  };

  const onTouchEnd = () => {
    if (pinchRef.current && pagesRef.current) {
      const live = parseFloat(pagesRef.current.dataset.liveZoom || ZOOM_STEPS[zoomIndex]);
      pagesRef.current.style.transform = '';
      let nearest = 0;
      let best = Infinity;
      ZOOM_STEPS.forEach((z, i) => {
        const diff = Math.abs(z - live);
        if (diff < best) {
          best = diff;
          nearest = i;
        }
      });
      setZoomIndex(nearest);
    }
    pinchRef.current = null;
  };

  const onDoubleClick = () => {
    setZoomIndex((i) =>
      i === DEFAULT_ZOOM_INDEX ? clampZoomIndex(DEFAULT_ZOOM_INDEX + 2) : DEFAULT_ZOOM_INDEX
    );
  };

  if (error) {
    return (
      <div className="pdf-error">
        Couldn't render this PDF inline.{' '}
        <a href={url} target="_blank" rel="noreferrer">
          Open it directly
        </a>{' '}
        instead.
        <div className="pdf-error-detail">{error}</div>
      </div>
    );
  }

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <button
          className="pdf-zoom-btn"
          onClick={() => setZoomIndex((i) => clampZoomIndex(i - 1))}
          disabled={zoomIndex === 0}
          aria-label="Zoom out"
        >
          −
        </button>
        <span className="pdf-zoom-level">{Math.round(ZOOM_STEPS[zoomIndex] * 100)}%</span>
        <button
          className="pdf-zoom-btn"
          onClick={() => setZoomIndex((i) => clampZoomIndex(i + 1))}
          disabled={zoomIndex === ZOOM_STEPS.length - 1}
          aria-label="Zoom in"
        >
          +
        </button>
        {numPages > 0 && (
          <span className="pdf-page-count">
            {currentPage} / {numPages}
          </span>
        )}
      </div>

      <div
        className="pdf-scroll"
        ref={scrollRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onDoubleClick={onDoubleClick}
      >
        {!pdf && <div className="loading-state">Loading PDF...</div>}
        {pdf && containerWidth > 0 && (
          <div className="pdf-pages" ref={pagesRef}>
            {Array.from({ length: numPages }, (_, i) => (
              <PdfPage
                key={i + 1}
                pdf={pdf}
                pageNumber={i + 1}
                containerWidth={containerWidth}
                zoom={ZOOM_STEPS[zoomIndex]}
                onVisible={handlePageVisible}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
