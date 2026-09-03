// renders an actual docx layout (fonts, table shading, page breaks) instead
// of the old mammoth-based plain-text dump. docx-preview builds real DOM
// nodes itself (no innerHTML/dangerouslySetInnerHTML involved), so unlike
// the old approach there's no raw-HTML injection risk from document content.
//
// docx-preview always lays the page out at its real Word size (e.g. 816px
// for a Letter page) - wider than a phone screen, so on mobile you'd only
// ever be able to scroll left/right. We track that natural size with a
// ResizeObserver (its box is unaffected by our own transform, so no
// feedback loop) and scale the whole page down with a CSS transform so
// it fits the screen by default, with zoom buttons and pinch-to-zoom
// layered on top (same idea as the PDF viewer).
import { useLayoutEffect, useEffect, useRef, useState } from 'react';

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
const DEFAULT_ZOOM_INDEX = 2; // 1.0 = fit the screen width
const MOBILE_QUERY = '(max-width: 720px)'; // same breakpoint the rest of the app uses

function clampZoomIndex(i) {
  return Math.min(Math.max(i, 0), ZOOM_STEPS.length - 1);
}

export default function DocxViewer({ file }) {
  const containerRef = useRef(null); // docx-preview renders directly into this
  const scrollRef = useRef(null);
  const shellRef = useRef(null);
  const pinchRef = useRef(null);
  const wrapperObserverRef = useRef(null);

  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [naturalSize, setNaturalSize] = useState(null); // real (unscaled) page size
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  );

  // fit-to-screen + zoom only apply below the app's mobile breakpoint -
  // desktop keeps the doc at its real, untouched size like before
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setStatus('loading');
    setNaturalSize(null);
    setZoomIndex(DEFAULT_ZOOM_INDEX);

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
        if (cancelled) return;

        // keep tracking the wrapper's real (unscaled) size after this too -
        // images and web fonts inside the doc can still be loading here,
        // and finish loading (growing the page) after this point. a
        // ResizeObserver's box is unaffected by the transform we apply
        // below, so this can't turn into a feedback loop with our own scale
        const wrapper = containerRef.current.querySelector('.docx-wrapper');
        if (wrapper) {
          const ro = new ResizeObserver((entries) => {
            const box = entries[0]?.borderBoxSize?.[0];
            const width = box ? box.inlineSize : entries[0].contentRect.width;
            const height = box ? box.blockSize : entries[0].contentRect.height;
            if (width > 0 && height > 0) setNaturalSize({ width, height });
          });
          ro.observe(wrapper);
          wrapperObserverRef.current = ro;
        }
        setStatus('ready');
      } catch (err) {
        console.error('docx render failed', err);
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      wrapperObserverRef.current?.disconnect();
      wrapperObserverRef.current = null;
    };
  }, [file]);

  // track available width so fit-to-screen stays correct across resizes
  // (orientation change, sidebar collapse/expand, etc)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitScale =
    isMobile && naturalSize && containerWidth > 0
      ? Math.min(containerWidth / naturalSize.width, 1)
      : 1;
  const scale = isMobile ? fitScale * ZOOM_STEPS[zoomIndex] : 1;

  // apply the scale transform and size the shell to match, so the page
  // doesn't leave its old full-size blank space behind in the layout.
  // on desktop, clear any inline styles so it renders exactly as before
  useLayoutEffect(() => {
    const wrapper = containerRef.current?.querySelector('.docx-wrapper');
    if (!wrapper) return;

    if (!isMobile) {
      wrapper.style.transform = '';
      wrapper.style.transformOrigin = '';
      if (shellRef.current) {
        shellRef.current.style.width = '';
        shellRef.current.style.height = '';
      }
      return;
    }

    if (!naturalSize) return;
    wrapper.style.transform = `scale(${scale})`;
    wrapper.style.transformOrigin = 'top left';
    if (shellRef.current) {
      shellRef.current.style.width = `${naturalSize.width * scale}px`;
      shellRef.current.style.height = `${naturalSize.height * scale}px`;
    }
  }, [scale, naturalSize, isMobile]);

  // pinch-to-zoom: live scale while fingers move, snap to a real zoom
  // step once they lift - same pattern as the PDF viewer. mobile only
  const onTouchStart = (e) => {
    if (!isMobile) return;
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchRef.current = {
        startDist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        startZoom: ZOOM_STEPS[zoomIndex],
      };
    }
  };

  const onTouchMove = (e) => {
    if (!isMobile) return;
    const wrapper = containerRef.current?.querySelector('.docx-wrapper');
    if (e.touches.length === 2 && pinchRef.current && wrapper) {
      const [a, b] = e.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const live = Math.min(
        Math.max((pinchRef.current.startZoom * dist) / pinchRef.current.startDist, 0.4),
        3
      );
      wrapper.style.transform = `scale(${fitScale * live})`;
      wrapper.dataset.liveZoom = live;
    }
  };

  const onTouchEnd = () => {
    if (!isMobile) return;
    const wrapper = containerRef.current?.querySelector('.docx-wrapper');
    if (pinchRef.current && wrapper) {
      const live = parseFloat(wrapper.dataset.liveZoom || ZOOM_STEPS[zoomIndex]);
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
    if (!isMobile) return;
    setZoomIndex((i) =>
      i === DEFAULT_ZOOM_INDEX ? clampZoomIndex(DEFAULT_ZOOM_INDEX + 2) : DEFAULT_ZOOM_INDEX
    );
  };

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

      {status === 'ready' && isMobile && (
        <div className="docx-toolbar">
          <button
            className="pdf-zoom-btn"
            onClick={() => setZoomIndex((i) => clampZoomIndex(i - 1))}
            disabled={zoomIndex === 0}
            aria-label="Zoom out"
          >
            −
          </button>
          <span className="pdf-zoom-level">
            {Math.round(ZOOM_STEPS[zoomIndex] * 100)}%
          </span>
          <button
            className="pdf-zoom-btn"
            onClick={() => setZoomIndex((i) => clampZoomIndex(i + 1))}
            disabled={zoomIndex === ZOOM_STEPS.length - 1}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>
      )}

      <div
        className="docx-scroll"
        ref={scrollRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onDoubleClick={onDoubleClick}
        style={{ display: status === 'ready' ? 'block' : 'none' }}
      >
        <div className="docx-scale-shell" ref={shellRef}>
          <div className="docx-render-target" ref={containerRef} />
        </div>
      </div>
    </div>
  );
}
