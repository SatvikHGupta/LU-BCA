import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_ZOOM_INDEX,
  ZOOM_STEPS,
  clampPage,
} from '../lib/viewerUtils.js';

export default function ViewerToolbar({
  zoomIndex,
  onZoomChange,
  currentPage,
  numPages,
  onGoToPage,
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(currentPage));
  const inputRef = useRef(null);

  useEffect(() => {
    if (!editing) {
      setDraft(String(currentPage));
    }
  }, [currentPage, editing]);

  const commitDraft = () => {
    setEditing(false);
    const parsed = parseInt(draft.trim(), 10);
    if (!Number.isFinite(parsed) || numPages <= 0) {
      setDraft(String(currentPage));
      return;
    }
    const target = clampPage(parsed, numPages);
    setDraft(String(target));
    onGoToPage(target);
  };

  return (
    <div className="viewer-toolbar">
      <div className="viewer-zoom-group">
        <button
          type="button"
          className="viewer-btn"
          onClick={() => onZoomChange(zoomIndex - 1)}
          disabled={zoomIndex === 0}
          aria-label="Zoom out"
          title="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className="viewer-zoom-level"
          onClick={() => onZoomChange(DEFAULT_ZOOM_INDEX)}
          title="Reset zoom to 100%"
        >
          {Math.round(ZOOM_STEPS[zoomIndex] * 100)}%
        </button>
        <button
          type="button"
          className="viewer-btn"
          onClick={() => onZoomChange(zoomIndex + 1)}
          disabled={zoomIndex === ZOOM_STEPS.length - 1}
          aria-label="Zoom in"
          title="Zoom in"
        >
          +
        </button>
      </div>

      {numPages > 0 && (
        <div className="viewer-page-nav">
          <button
            type="button"
            className="viewer-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onGoToPage(clampPage(currentPage - 1, numPages))}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            title="Previous page"
          >
            ‹
          </button>

          <form
            className="viewer-page-form"
            onSubmit={(e) => {
              e.preventDefault();
              commitDraft();
              inputRef.current?.blur();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              className="viewer-page-input"
              aria-label="Page number"
              title="Type page number and press Enter"
              value={editing ? draft : String(currentPage)}
              onFocus={(e) => {
                setEditing(true);
                setDraft(String(currentPage));
                e.target.select();
              }}
              onChange={(e) => {
                setDraft(e.target.value.replace(/[^0-9]/g, ''));
              }}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditing(false);
                  setDraft(String(currentPage));
                  inputRef.current?.blur();
                }
              }}
            />
            <span className="viewer-page-total">/ {numPages}</span>
          </form>

          <button
            type="button"
            className="viewer-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onGoToPage(clampPage(currentPage + 1, numPages))}
            disabled={currentPage >= numPages}
            aria-label="Next page"
            title="Next page"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
