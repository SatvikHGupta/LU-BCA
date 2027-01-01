// Custom PDF viewer with comfortable reading width, smooth single-container
// scrolling, zero-flicker zoom, off-screen page unloading, and direct page jump.
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import ViewerToolbar from './ViewerToolbar.jsx';
import {
  DEFAULT_ZOOM_INDEX,
  ZOOM_STEPS,
  clampPage,
  clampZoomIndex,
  findMostVisiblePage,
  scrollElementToPage,
} from '../lib/viewerUtils.js';

const MAX_FIT_WIDTH = 700;

let pdfjsPromise = null;
let sharedWorker = null;

function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjsLib) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      return pdfjsLib;
    });
  }
  return pdfjsPromise;
}

function getSharedWorker(pdfjsLib) {
  if (!sharedWorker || sharedWorker.destroyed) {
    sharedWorker = new pdfjsLib.PDFWorker({ name: 'lu-bca-pdf-worker' });
  }
  return sharedWorker;
}

const PdfPage = memo(function PdfPage({
  pdf,
  pageNumber,
  baseWidth,
  zoom,
  defaultAspect,
  shouldRender,
  registerPageEl,
}) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const pageProxyRef = useRef(null);
  const renderTaskRef = useRef(null);
  const renderedRef = useRef(false);
  const [rendered, setRendered] = useState(false);
  const [aspect, setAspect] = useState(defaultAspect);

  const setWrapperRef = useCallback(
    (el) => {
      wrapperRef.current = el;
      registerPageEl(pageNumber, el);
    },
    [pageNumber, registerPageEl]
  );

  useEffect(() => {
    if (!shouldRender || !pdf || baseWidth <= 0) {
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      renderedRef.current = false;
      setRendered(false);
      pageProxyRef.current?.cleanup?.();
      pageProxyRef.current = null;
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const page = pageProxyRef.current || (await pdf.getPage(pageNumber));
        if (cancelled) {
          if (!pageProxyRef.current) page.cleanup?.();
          return;
        }
        pageProxyRef.current = page;

        const baseViewport = page.getViewport({ scale: 1 });
        const nextAspect = baseViewport.height / baseViewport.width;
        setAspect((prev) =>
          Math.abs(prev - nextAspect) > 0.001 ? nextAspect : prev
        );

        const cssWidth = baseWidth * zoom;
        const scale = cssWidth / baseViewport.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr });
        const targetW = Math.max(1, Math.floor(viewport.width));
        const targetH = Math.max(1, Math.floor(viewport.height));

        const visibleCanvas = canvasRef.current;
        if (!visibleCanvas || cancelled) return;

        // First render draws directly to the page canvas (half memory);
        // subsequent zoom/resize renders draw offscreen first so the page never flashes white.
        const useOffscreen = renderedRef.current;
        const drawCanvas = useOffscreen ? document.createElement('canvas') : visibleCanvas;
        drawCanvas.width = targetW;
        drawCanvas.height = targetH;
        const ctx = drawCanvas.getContext('2d');
        if (!ctx || cancelled) return;

        renderTaskRef.current?.cancel();
        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;

        await task.promise;
        if (cancelled) return;

        if (useOffscreen) {
          const cur = canvasRef.current;
          if (!cur) return;
          cur.width = targetW;
          cur.height = targetH;
          cur.getContext('2d')?.drawImage(drawCanvas, 0, 0);
        }

        renderedRef.current = true;
        setRendered(true);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error(`pdf.js: failed rendering page ${pageNumber}`, err);
        }
      }
    }, renderedRef.current || pageNumber <= 3 ? 0 : 45);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
    };
  }, [shouldRender, pdf, pageNumber, baseWidth, zoom]);

  useEffect(() => {
    return () => {
      renderTaskRef.current?.cancel();
      pageProxyRef.current?.cleanup?.();
      pageProxyRef.current = null;
    };
  }, []);

  const pageWidth = Math.round(baseWidth * zoom);
  const pageHeight = Math.round(pageWidth * aspect);

  return (
    <div
      ref={setWrapperRef}
      data-page={pageNumber}
      className="pdf-page"
      style={{ width: pageWidth, height: pageHeight }}
    >
      {!rendered && <div className="pdf-page-skeleton" />}
      {shouldRender && (
        <canvas
          ref={canvasRef}
          style={{ display: rendered ? 'block' : 'none' }}
        />
      )}
    </div>
  );
});

export default function PdfViewer({ url }) {
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [defaultAspect, setDefaultAspect] = useState(1.414);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [containerWidth, setContainerWidth] = useState(0);
  const [renderedPages, setRenderedPages] = useState(() => new Set([1, 2, 3]));

  const scrollRef = useRef(null);
  const pagesRef = useRef(null);
  const pinchRef = useRef(null);
  const pageElementsRef = useRef(new Map());
  const renderObserverRef = useRef(null);
  const zoomAnchorRef = useRef(null);
  const programmaticScrollTopRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;

    setPdf(null);
    setError(null);
    setNumPages(0);
    setDefaultAspect(1.414);
    setCurrentPage(1);
    setZoomIndex(DEFAULT_ZOOM_INDEX);
    setRenderedPages(new Set([1, 2, 3]));

    (async () => {
      try {
        const pdfjsLib = await loadPdfJs();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({
          url,
          worker: getSharedWorker(pdfjsLib),
        });
        const doc = await loadingTask.promise;

        if (cancelled) {
          loadingTask.destroy?.().catch(() => {});
          return;
        }

        try {
          const firstPage = await doc.getPage(1);
          if (!cancelled) {
            const vp = firstPage.getViewport({ scale: 1 });
            if (vp.width > 0 && vp.height > 0) {
              setDefaultAspect(vp.height / vp.width);
            }
          }
          firstPage.cleanup?.();
        } catch {
          // keep default aspect
        }

        if (cancelled) {
          loadingTask.destroy?.().catch(() => {});
          return;
        }

        setPdf(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          console.error('pdf.js: failed to load document', err);
          setError(err?.message || 'Unknown error');
        }
      }
    })();

    return () => {
      cancelled = true;
      loadingTask?.destroy?.().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const style = getComputedStyle(el);
      const padX =
        (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const next = Math.max(el.clientWidth - padX, 0);
      setContainerWidth((prev) => (Math.abs(prev - next) >= 1 ? next : prev));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const baseWidth = Math.min(containerWidth, MAX_FIT_WIDTH);

  const getOrderedElements = useCallback(() => {
    const list = [];
    for (let p = 1; p <= numPages; p++) {
      const el = pageElementsRef.current.get(p);
      if (el) list.push(el);
    }
    return list;
  }, [numPages]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !pdf || numPages === 0 || baseWidth <= 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setRenderedPages((prev) => {
          let next = null;
          for (const entry of entries) {
            const pageNum = Number(entry.target.dataset.page);
            if (!pageNum) continue;
            const currentlyIn = (next ?? prev).has(pageNum);
            if (entry.isIntersecting && !currentlyIn) {
              if (!next) next = new Set(prev);
              next.add(pageNum);
            } else if (!entry.isIntersecting && currentlyIn) {
              if (!next) next = new Set(prev);
              next.delete(pageNum);
            }
          }
          return next ?? prev;
        });
      },
      { root, rootMargin: '600px 0px', threshold: 0 }
    );

    renderObserverRef.current = observer;
    for (const el of pageElementsRef.current.values()) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
      renderObserverRef.current = null;
    };
  }, [pdf, numPages, baseWidth]);

  const registerPageEl = useCallback((pageNumber, el) => {
    const prevEl = pageElementsRef.current.get(pageNumber);
    if (prevEl && prevEl !== el) {
      renderObserverRef.current?.unobserve(prevEl);
      pageElementsRef.current.delete(pageNumber);
    }
    if (el) {
      pageElementsRef.current.set(pageNumber, el);
      renderObserverRef.current?.observe(el);
    }
  }, []);

  const updateCurrentPage = useCallback(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || numPages === 0) return;
    const best = findMostVisiblePage(getOrderedElements(), scrollEl);
    setCurrentPage((prev) => (prev !== best ? best : prev));
  }, [numPages, getOrderedElements]);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || !pdf || numPages === 0) return;

    let rafId = 0;
    const onScroll = () => {
      if (
        programmaticScrollTopRef.current !== null &&
        Math.abs(scrollEl.scrollTop - programmaticScrollTopRef.current) < 2
      ) {
        programmaticScrollTopRef.current = null;
        return;
      }
      programmaticScrollTopRef.current = null;
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        updateCurrentPage();
      });
    };

    updateCurrentPage();
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollEl.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [pdf, numPages, baseWidth, updateCurrentPage]);

  const captureZoomAnchor = useCallback(() => {
    const scrollEl = scrollRef.current;
    const pageEl = pageElementsRef.current.get(currentPage);
    if (!scrollEl || !pageEl) return;
    const viewRect = scrollEl.getBoundingClientRect();
    const pageRect = pageEl.getBoundingClientRect();
    const ratioY =
      pageRect.height > 0 ? (viewRect.top - pageRect.top) / pageRect.height : 0;
    const ratioX =
      scrollEl.scrollWidth > scrollEl.clientWidth
        ? (scrollEl.scrollLeft + scrollEl.clientWidth / 2) / scrollEl.scrollWidth
        : 0.5;
    zoomAnchorRef.current = { page: currentPage, ratioY, ratioX };
  }, [currentPage]);

  const changeZoomIndex = useCallback(
    (nextIndex) => {
      const clamped = clampZoomIndex(nextIndex);
      if (clamped === zoomIndex) return;
      captureZoomAnchor();
      setZoomIndex(clamped);
    },
    [zoomIndex, captureZoomAnchor]
  );

  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current;
    zoomAnchorRef.current = null;
    if (!anchor) return;
    const scrollEl = scrollRef.current;
    const pageEl = pageElementsRef.current.get(anchor.page);
    if (!scrollEl || !pageEl) return;
    const viewRect = scrollEl.getBoundingClientRect();
    const pageRect = pageEl.getBoundingClientRect();
    const targetTop =
      scrollEl.scrollTop +
      (pageRect.top - viewRect.top) +
      anchor.ratioY * pageRect.height;
    scrollEl.scrollTop = Math.max(0, targetTop);

    if (scrollEl.scrollWidth > scrollEl.clientWidth) {
      scrollEl.scrollLeft = Math.max(
        0,
        anchor.ratioX * scrollEl.scrollWidth - scrollEl.clientWidth / 2
      );
    } else {
      scrollEl.scrollLeft = 0;
    }
  }, [zoomIndex]);

  const handleGoToPage = useCallback(
    (targetPage) => {
      if (numPages <= 0) return;
      const target = clampPage(targetPage, numPages);
      setRenderedPages((prev) => {
        const next = new Set(prev);
        for (let p = Math.max(1, target - 1); p <= Math.min(numPages, target + 1); p++) {
          next.add(p);
        }
        return next;
      });
      setCurrentPage(target);
      scrollElementToPage(getOrderedElements(), target, scrollRef.current);
      if (scrollRef.current) {
        programmaticScrollTopRef.current = scrollRef.current.scrollTop;
      }
    },
    [numPages, getOrderedElements]
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pinchRef.current && pagesRef.current) {
        e.preventDefault();
        const [a, b] = e.touches;
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        const live = Math.min(
          Math.max(
            (pinchRef.current.startZoom * dist) / pinchRef.current.startDist,
            0.4
          ),
          3
        );
        pagesRef.current.style.willChange = 'transform';
        pagesRef.current.style.transform = `scale(${live / ZOOM_STEPS[zoomIndex]})`;
        pagesRef.current.dataset.liveZoom = String(live);
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, [zoomIndex]);

  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchRef.current = {
        startDist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        startZoom: ZOOM_STEPS[zoomIndex],
      };
    }
  };

  const onTouchEnd = () => {
    if (pinchRef.current && pagesRef.current) {
      const live = parseFloat(
        pagesRef.current.dataset.liveZoom || String(ZOOM_STEPS[zoomIndex])
      );
      delete pagesRef.current.dataset.liveZoom;
      pagesRef.current.style.transform = '';
      pagesRef.current.style.willChange = '';
      let nearest = 0;
      let best = Infinity;
      ZOOM_STEPS.forEach((z, i) => {
        const diff = Math.abs(z - live);
        if (diff < best) {
          best = diff;
          nearest = i;
        }
      });
      changeZoomIndex(nearest);
    }
    pinchRef.current = null;
  };

  const onDoubleClick = () => {
    changeZoomIndex(
      zoomIndex === DEFAULT_ZOOM_INDEX ? DEFAULT_ZOOM_INDEX + 2 : DEFAULT_ZOOM_INDEX
    );
  };

  const onKeyDown = (e) => {
    // leave modified arrows (Alt+Left = back) to the app
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.tagName === 'INPUT' || numPages <= 0) return;
    if (e.key === 'PageDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      handleGoToPage(currentPage + 1);
    } else if (e.key === 'PageUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      handleGoToPage(currentPage - 1);
    }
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
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="viewer-frame pdf-viewer" onKeyDown={onKeyDown}>
      <ViewerToolbar
        zoomIndex={zoomIndex}
        onZoomChange={changeZoomIndex}
        currentPage={currentPage}
        numPages={numPages}
        onGoToPage={handleGoToPage}
      />

      <div
        className="viewer-scroll pdf-scroll"
        ref={scrollRef}
        tabIndex={0}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onDoubleClick={onDoubleClick}
      >
        {!pdf && <div className="loading-state">Loading PDF...</div>}
        {pdf && baseWidth > 0 && (
          <div className="pdf-pages" ref={pagesRef}>
            {Array.from({ length: numPages }, (_, i) => {
              const pageNumber = i + 1;
              return (
                <PdfPage
                  key={pageNumber}
                  pdf={pdf}
                  pageNumber={pageNumber}
                  baseWidth={baseWidth}
                  zoom={ZOOM_STEPS[zoomIndex]}
                  defaultAspect={defaultAspect}
                  shouldRender={renderedPages.has(pageNumber)}
                  registerPageEl={registerPageEl}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
