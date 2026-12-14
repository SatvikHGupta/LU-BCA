// renders notesTree recursively - 2-way synced with the main area:
// drilling in main mirrors open folders here, and tapping a folder here
// expands it AND opens that folder's blocks in the main area
import { memo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import SearchBar from './SearchBar.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import {
  notesTree,
  pathnameToActivePath,
  pathToNoteRoute,
} from '../lib/notesLoader.js';
import { getFolderAccent } from '../lib/themeAccents.js';
import { preloadNote } from '../lib/preload.js';
import FileIcon from './FileIcon.jsx';

function sortEntries(children) {
  return Object.values(children).sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

const TreeFile = memo(function TreeFile({ node, isActive, onNavigate }) {
  return (
    <Link
      to={pathToNoteRoute(node.path)}
      className={`tree-file${isActive ? ' active' : ''}`}
      title={node.title}
      onPointerEnter={() => preloadNote(node)}
      onFocus={() => preloadNote(node)}
      onClick={onNavigate}
    >
      <FileIcon ext={node.ext} className="file-icon" />
      <span className="tree-file-name">{node.title}</span>
    </Link>
  );
});

const TreeFolder = memo(function TreeFolder({
  node,
  activeSubpath,
  isExactActive,
  accentHex,
  onSelectFolder,
  onNavigate,
}) {
  const isOpen = Boolean(activeSubpath) || isExactActive;
  const entries = isOpen ? sortEntries(node.children) : null;

  return (
    <details className="tree-folder" open={isOpen}>
      <summary
        className={isExactActive ? 'is-active' : undefined}
        title={node.name}
        onClick={(e) => {
          e.preventDefault();
          const targetRoute =
            isOpen && isExactActive && node.parent
              ? node.parent.route
              : node.route;
          onSelectFolder(targetRoute);
        }}
      >
        <span className="caret" style={{ color: accentHex }}>
          ▸
        </span>
        <span className="tree-folder-dot" style={{ background: accentHex }} />
        <span className="tree-folder-name">{node.name}</span>
      </summary>
      {isOpen && (
        <div className="tree-children">
          {entries.map((child, idx) => (
            <TreeNode
              key={child.path || child.name}
              node={child}
              index={idx}
              activePath={activeSubpath}
              onSelectFolder={onSelectFolder}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </details>
  );
});

function TreeNode({
  node,
  index = 0,
  activePath,
  onSelectFolder,
  onNavigate,
}) {
  if (node.type === 'file') {
    return (
      <TreeFile
        node={node}
        isActive={activePath === node.path}
        onNavigate={onNavigate}
      />
    );
  }

  const isExactActive = activePath === node.path;
  const activeSubpath =
    activePath && activePath.startsWith(`${node.path}/`) ? activePath : null;
  const accentHex = getFolderAccent(node, index).hex;

  return (
    <TreeFolder
      node={node}
      activeSubpath={activeSubpath}
      isExactActive={isExactActive}
      accentHex={accentHex}
      onSelectFolder={onSelectFolder}
      onNavigate={onNavigate}
    />
  );
}

// chevron used on the desktop collapse toggle, flips via CSS when collapsed
function CollapseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
      <path
        d="M15 5l-7 7 7 7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Sidebar({
  theme,
  onToggleTheme,
  mobileOpen,
  onClose,
  collapsed,
  onToggleCollapse,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const activePath = pathnameToActivePath(location.pathname);
  const topLevel = sortEntries(notesTree.children);
  const handleNavigate = mobileOpen ? onClose : undefined;

  return (
    <aside
      className={`sidebar${mobileOpen ? ' is-open' : ''}${
        collapsed ? ' is-collapsed' : ''
      }`}
    >
      <div className="sidebar-header">
        <div className="sidebar-header-row">
          <div>
            <Link to="/" className="sidebar-header-link" onClick={handleNavigate}>
              <h1>LU BCA Notes</h1>
            </Link>
          </div>
          <div className="sidebar-header-actions">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              className="sidebar-collapse-btn"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <CollapseIcon />
            </button>
            <button
              className="sidebar-close-btn"
              onClick={onClose}
              aria-label="Close notes menu"
            >
              ✕
            </button>
          </div>
        </div>
      </div>
      <div className="sidebar-search-wrap">
        <SearchBar />
      </div>
      <nav className="sidebar-tree">
        {topLevel.map((node, idx) => (
          <TreeNode
            key={node.path || node.name}
            node={node}
            index={idx}
            activePath={activePath}
            onSelectFolder={navigate}
            onNavigate={handleNavigate}
          />
        ))}
      </nav>
      <div className="sidebar-footer">
        <div className="footer-line">
          Contact{' '}
          <Link to="/contact" className="footer-name-btn" onClick={handleNavigate}>
            Satvik <span className="footer-arrow" aria-hidden="true">↗</span>
          </Link>{' '}
          to add anything.
        </div>
        <div className="footer-line">
          Made with <span className="heart">♥</span>
        </div>
      </div>
    </aside>
  );
}
