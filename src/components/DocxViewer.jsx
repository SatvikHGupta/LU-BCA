// Renders an actual docx layout (fonts, table shading, page breaks) using
// per-page scaled slots (avoids GPU texture limits on huge documents), unified
// toolbar, page tracking, and direct page jump.
import {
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
const FALLBACK_PAGE_WIDTH = 794;

let docxPreviewPromise = null;
function loadDocxPreview() {
  if (!docxPreviewPromise) {
    docxPreviewPromise = import('docx-preview');
  }
  return docxPreviewPromise;
}

export default function DocxViewer({ file }) {
  const containerRef = useRef(null);
  const scrollRef = useRef(null);
  const pinchRef = useRef(null);
  const sectionObserverRef = useRef(null);
  const pageSlotsRef = useRef([]); // [{ slot, sec, w, h }]
  const zoomAnchorRef = useRef(null);
  const programmaticScrollTopRef = useRef(null);

  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [maxNaturalWidth, setMaxNaturalWidth] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    let cancelled = false;
    setStatus('loading');
    setMaxNaturalWidth(0);
    setZoomIndex(DEFAULT_ZOOM_INDEX);
    setNumPages(0);
    setCurrentPage(1);
    pageSlotsRef.current = [];

    (async () => {
      try {
        const [{ renderAsync }, url] = await Promise.all([
          loadDocxPreview(),
          file.loadUrl(),
        ]);
        if (cancelled) return;

        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (cancelled || !containerRef.current) return;

        containerRef.current.innerHTML = '';
        await renderAsync(blob, containerRef.current, undefined, {
          className: 'docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
          experimental: true,
          useBase64URL: true,
        });
        if (cancelled) return;

        const wrapper = containerRef.current.querySelector('.docx-wrapper');
        if (wrapper) {
          const sections = Array.from(wrapper.querySelectorAll(':scope > section.docx'));
          const slots = [];
          let widest = 0;

          for (const sec of sections) {
            if (!sec.style.width) {
              sec.style.width = `${FALLBACK_PAGE_WIDTH}px`;
            }
            const w = sec.offsetWidth || sec.getBoundingClientRect().width || FALLBACK_PAGE_WIDTH;
            sec.style.width = `${w}px`;
            const h = sec.offsetHeight || sec.getBoundingClientRect().height || 1056;
            widest = Math.max(widest, w);

            const slot = document.createElement('div');
            slot.className = 'docx-page-slot';
            slot.style.width = `${Math.round(w)}px`;
            slot.style.height = `${Math.round(h)}px`;
            slot.style.containIntrinsicSize = `auto ${Math.round(h)}px`;
            sec.parentNode.insertBefore(slot, sec);
            slot.appendChild(sec);
            slots.push({ slot, sec, w, h });
          }

          pageSlotsRef.current = slots;
          setNumPages(slots.length);
          setMaxNaturalWidth(widest);

          // Keep individual slot sizes accurate if embedded content changes height
          const ro = new ResizeObserver((entries) => {
            let nextWidest = 0;
            for (const entry of entries) {
              const item = slots.find((s) => s.sec === entry.target);
              if (!item) continue;
              const h = item.sec.offsetHeight;
              if (h > 0) {
                item.h = h;
                const currentScale = Number(wrapper.dataset.scale || '1');
                const sw = Math.round(item.w * currentScale);
                const sh = Math.round(h * currentScale);
                item.slot.style.width = `${sw}px`;
                item.slot.style.height = `${sh}px`;
                item.slot.style.containIntrinsicSize = `auto ${sh}px`;
              }
            }
            for (const s of slots) nextWidest = Math.max(nextWidest, s.w);
            if (nextWidest > 0) {
              setMaxNaturalWidth((prev) =>
                Math.abs(prev - nextWidest) >= 1 ? nextWidest : prev
              );
            }
          });
          for (const item of slots) ro.observe(item.sec);
          sectionObserverRef.current = ro;
        }
        setStatus('ready');
      } catch (err) {
        if (!cancelled && err?.name !== 'AbortError') {
          console.error('docx render failed', err);
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      sectionObserverRef.current?.disconnect();
      sectionObserverRef.current = null;
    };
  }, [file]);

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

  const fitTargetWidth =
    containerWidth > 0 ? Math.min(containerWidth, MAX_FIT_WIDTH) : MAX_FIT_WIDTH;
  const fitScale =
    maxNaturalWidth > 0 && fitTargetWidth > 0
      ? Math.min(fitTargetWidth / maxNaturalWidth, 1)
      : 1;
  const scale = fitScale * ZOOM_STEPS[zoomIndex];

  const applyScaleToSlots = useCallback((nextScale) => {
    const wrapper = containerRef.current?.querySelector('.docx-wrapper');
    if (wrapper) wrapper.dataset.scale = String(nextScale);

    const isIdentity = Math.abs(nextScale - 1) < 0.001;
    for (const item of pageSlotsRef.current) {
      const sw = Math.round(item.w * nextScale);
      const sh = Math.round(item.h * nextScale);
      item.slot.style.width = `${sw}px`;
      item.slot.style.height = `${sh}px`;
      item.slot.style.containIntrinsicSize = `auto ${sh}px`;
      item.sec.style.width = `${item.w}px`;
      if (isIdentity) {
        item.sec.style.transform = '';
        item.sec.style.transformOrigin = '';
      } else {
        item.sec.style.transform = `scale(${nextScale})`;
        item.sec.style.transformOrigin = 'top left';
      }
    }
  }, []);

  useLayoutEffect(() => {
    if (status !== 'ready' || pageSlotsRef.current.length === 0) return;
    applyScaleToSlots(scale);

    const anchor = zoomAnchorRef.current;
    zoomAnchorRef.current = null;
    if (anchor) {
      const scrollEl = scrollRef.current;
      const pageEl = pageSlotsRef.current[anchor.page - 1]?.slot;
      if (scrollEl && pageEl) {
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
      }
    }
  }, [status, scale, applyScaleToSlots]);

  const updateCurrentPage = useCallback(() => {
    const scrollEl = scrollRef.current;
    const slots = pageSlotsRef.current;
    if (!scrollEl || slots.length === 0) return;
    const best = findMostVisiblePage(
      slots.map((s) => s.slot),
      scrollEl
    );
    setCurrentPage((prev) => (prev !== best ? best : prev));
  }, []);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || status !== 'ready' || numPages === 0) return;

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
  }, [status, numPages, scale, updateCurrentPage]);

  const captureZoomAnchor = useCallback(() => {
    const scrollEl = scrollRef.current;
    const pageEl = pageSlotsRef.current[currentPage - 1]?.slot;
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

  const handleGoToPage = useCallback((targetPage) => {
    const slots = pageSlotsRef.current;
    if (slots.length === 0) return;
    const target = clampPage(targetPage, slots.length);
    setCurrentPage(target);
    scrollElementToPage(
      slots.map((s) => s.slot),
      target,
      scrollRef.current
    );
    if (scrollRef.current) {
      programmaticScrollTopRef.current = scrollRef.current.scrollTop;
    }
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pinchRef.current) {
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
        applyScaleToSlots(fitScale * live);
        el.dataset.liveZoom = String(live);
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, [fitScale, applyScaleToSlots]);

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
    const el = scrollRef.current;
    if (pinchRef.current && el) {
      const live = parseFloat(
        el.dataset.liveZoom || String(ZOOM_STEPS[zoomIndex])
      );
      delete el.dataset.liveZoom;
      let nearest = 0;
      let best = Infinity;
      ZOOM_STEPS.forEach((z, i) => {
        const diff = Math.abs(z - live);
        if (diff < best) {
          best = diff;
          nearest = i;
        }
      });
      applyScaleToSlots(fitScale * ZOOM_STEPS[nearest]);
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

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="viewer-frame docx-viewer" onKeyDown={onKeyDown}>
      <ViewerToolbar
        zoomIndex={zoomIndex}
        onZoomChange={changeZoomIndex}
        currentPage={currentPage}
        numPages={status === 'ready' ? numPages : 0}
        onGoToPage={handleGoToPage}
      />

      <div
        className="viewer-scroll docx-scroll"
        ref={scrollRef}
        tabIndex={0}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onDoubleClick={onDoubleClick}
      >
        {status === 'loading' && (
          <div className="loading-state">Rendering document...</div>
        )}
        {status === 'error' && (
          <div className="loading-state">
            Couldn't render this document inline - try downloading it instead.
          </div>
        )}
        <div
          className="docx-stage"
          style={
            status === 'ready' && maxNaturalWidth > 0
              ? undefined
              : { position: 'absolute', visibility: 'hidden', pointerEvents: 'none' }
          }
        >
          <div className="docx-render-target" ref={containerRef} />
        </div>
      </div>
    </div>
  );
}
