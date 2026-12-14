export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
export const DEFAULT_ZOOM_INDEX = 2; // 1.0 = fit container width (up to 100% on desktop for docx)

export function clampZoomIndex(i) {
  return Math.min(Math.max(i, 0), ZOOM_STEPS.length - 1);
}

export function clampPage(page, numPages) {
  if (numPages <= 0) return 1;
  return Math.min(Math.max(page, 1), numPages);
}

/**
 * Finds the 1-based index of the element with the largest visible vertical
 * overlap inside `scrollEl` using binary search + local scan (O(log N)).
 */
export function findMostVisiblePage(elements, scrollEl) {
  const total = elements.length;
  if (!scrollEl || total === 0) return 1;

  const viewRect = scrollEl.getBoundingClientRect();
  if (viewRect.height <= 0) return 1;

  // Binary search for the first element whose bottom enters the viewport
  let lo = 0;
  let hi = total - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const rect = elements[mid].getBoundingClientRect();
    if (rect.bottom <= viewRect.top) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  let bestPage = lo + 1;
  let bestOverlap = -1;
  const start = Math.max(0, lo - 1);

  for (let i = start; i < total; i++) {
    const rect = elements[i].getBoundingClientRect();
    if (rect.top >= viewRect.bottom && i > lo) break;
    const overlap =
      Math.min(rect.bottom, viewRect.bottom) - Math.max(rect.top, viewRect.top);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestPage = i + 1;
    }
  }

  return bestPage;
}

/**
 * Scrolls `scrollEl` directly to the 1-based `pageNumber` element.
 */
export function scrollElementToPage(elements, pageNumber, scrollEl, behavior = 'auto') {
  if (!scrollEl || elements.length === 0) return;
  const idx = clampPage(pageNumber, elements.length) - 1;
  const targetEl = elements[idx];
  if (!targetEl) return;

  const viewRect = scrollEl.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  const nextTop = scrollEl.scrollTop + (targetRect.top - viewRect.top) - 12;
  scrollEl.scrollTo({
    top: Math.max(0, nextTop),
    behavior,
  });
}
