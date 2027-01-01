import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar.jsx';
import FolderExplorer from './components/FolderExplorer.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { seoFor } from './lib/seo.js';
import Home from './pages/Home.jsx';
import {
  findFileByPath,
  folderPathnameToFolderNode,
  notePathnameToFilePath,
} from './lib/notesLoader.js';

const NotePage = lazy(() => import('./pages/NotePage.jsx'));
const ContactPage = lazy(() => import('./pages/ContactPage.jsx'));
const AboutPage = lazy(() => import('./pages/AboutPage.jsx'));

function ContentRoute() {
  const location = useLocation();
  const folder = folderPathnameToFolderNode(location.pathname);
  if (folder) {
    return <FolderExplorer folder={folder} />;
  }
  return <NotePage />;
}

function getParentFallbackRoute(pathname) {
  if (!pathname || pathname === '/') return null;
  if (pathname === '/contact') return '/';
  const folder = folderPathnameToFolderNode(pathname);
  if (folder?.parent) return folder.parent.route;
  const file = findFileByPath(notePathnameToFilePath(pathname));
  if (file?.parent) return file.parent.route;
  return '/';
}

function isInsideHorizontallyScrollable(target, boundary) {
  let el = target;
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 4) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

function getInitialTheme() {
  const saved = localStorage.getItem('notes-theme');
  if (saved) return saved;
  return window.matchMedia?.('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';
}

// desktop sidebar collapse state, remembered across visits
function getInitialCollapsed() {
  return localStorage.getItem('notes-sidebar-collapsed') === '1';
}

function HamburgerIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
      <path
        d="M4 6h16M4 12h16M4 18h16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(getInitialCollapsed);
  const [swipeHint, setSwipeHint] = useState(null); // 'back' | 'forward' | null

  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);
  const highestHistoryIdxRef = useRef(0);

  useEffect(() => {
    const idx = Number(window.history.state?.idx ?? 0);
    if (idx > highestHistoryIdxRef.current) {
      highestHistoryIdxRef.current = idx;
    }
  }, [location]);

  // keep head tags in sync on client-side navigation
  useEffect(() => {
    const path = location.pathname.replace(/(.)\/+$/, '$1');
    const node = folderPathnameToFolderNode(path) || findFileByPath(notePathnameToFilePath(path));
    const meta = seoFor(node, path);
    const set = (sel, attr, val) => document.querySelector(sel)?.setAttribute(attr, val);
    document.title = meta.title;
    set('meta[name="description"]', 'content', meta.description);
    set('meta[name="robots"]', 'content', meta.noindex ? 'noindex' : 'index,follow,max-image-preview:large');
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = new URL(path, canonical.href).href;
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('notes-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('notes-sidebar-collapsed', sidebarCollapsed ? '1' : '0');
  }, [sidebarCollapsed]);

  // close the mobile drawer automatically whenever the route changes
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // stop the page scrolling behind the drawer while it's open, and let
  // Escape close it too (backdrop click isn't keyboard-reachable by design,
  // same as the lightbox, so Escape is the real keyboard path)
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : '';
    if (!sidebarOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  // Alt+ArrowLeft / Alt+ArrowRight keyboard shortcuts matching browser Back/Forward
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const curIdx = Number(window.history.state?.idx ?? 0);
        if (curIdx > 0) navigate(-1);
        else {
          const fallback = getParentFallbackRoute(location.pathname);
          if (fallback) navigate(fallback);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const curIdx = Number(window.history.state?.idx ?? 0);
        if (curIdx < highestHistoryIdxRef.current) navigate(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [location.pathname, navigate]);

  // Touch horizontal swipe Back/Forward on mobile (skips pinch & zoomed horizontal scrollables)
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    let startX = null;
    let startY = null;
    let startTime = 0;
    let activeDir = null;

    const resetSwipe = () => {
      startX = null;
      startY = null;
      activeDir = null;
      setSwipeHint(null);
    };

    const onTouchStart = (e) => {
      if (
        sidebarOpen ||
        e.touches.length !== 1 ||
        document.querySelector('.lightbox') ||
        isInsideHorizontallyScrollable(e.target, el)
      ) {
        resetSwipe();
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
      activeDir = null;
    };

    const onTouchMove = (e) => {
      if (startX === null || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) {
        resetSwipe();
        return;
      }

      const curIdx = Number(window.history.state?.idx ?? 0);
      const canGoBack = curIdx > 0 || Boolean(getParentFallbackRoute(location.pathname));
      const canGoFwd = curIdx < highestHistoryIdxRef.current;

      if (dx > 52 && Math.abs(dx) > Math.abs(dy) * 1.4 && canGoBack) {
        activeDir = 'back';
        setSwipeHint('back');
      } else if (dx < -52 && Math.abs(dx) > Math.abs(dy) * 1.4 && canGoFwd) {
        activeDir = 'forward';
        setSwipeHint('forward');
      } else {
        activeDir = null;
        setSwipeHint(null);
      }
    };

    const onTouchEnd = (e) => {
      if (startX === null) return;
      const changed = e.changedTouches?.[0];
      const dx = changed ? changed.clientX - startX : 0;
      const dy = changed ? changed.clientY - startY : 0;
      const elapsed = Date.now() - startTime;
      const commitDir = activeDir;
      resetSwipe();

      if (
        !commitDir ||
        elapsed > 750 ||
        Math.abs(dx) < 68 ||
        Math.abs(dx) <= Math.abs(dy) * 1.4
      ) {
        return;
      }

      const curIdx = Number(window.history.state?.idx ?? 0);
      if (commitDir === 'back') {
        if (curIdx > 0) navigate(-1);
        else {
          const fallback = getParentFallbackRoute(location.pathname);
          if (fallback) navigate(fallback);
        }
      } else if (commitDir === 'forward' && curIdx < highestHistoryIdxRef.current) {
        navigate(1);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', resetSwipe, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', resetSwipe);
    };
  }, [sidebarOpen, location.pathname, navigate]);

  return (
    <div className="app-shell">
      <div className="mobile-topbar">
        <button
          className="hamburger-btn"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open notes menu"
        >
          <HamburgerIcon />
        </button>
        <span className="mobile-topbar-title">LU BCA Notes</span>
      </div>

      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- decorative backdrop, Escape (above) is the real keyboard path */}
      <div
        className={`sidebar-backdrop${sidebarOpen ? ' is-open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <Sidebar
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
        }
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <main className="main" ref={mainRef}>
        {swipeHint && (
          <div className={`swipe-pill swipe-pill--${swipeHint}`} aria-hidden="true">
            {swipeHint === 'back' ? '← Back' : 'Forward →'}
          </div>
        )}
        <ErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<div className="loading-state">Loading...</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/*" element={<ContentRoute />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
