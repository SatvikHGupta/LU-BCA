// renders notesTree recursively - works at any folder depth, so adding
// a new semester or a new subject folder needs zero changes here
import { Link, useLocation } from 'react-router-dom';
import SearchBar from './SearchBar.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { notesTree } from '../lib/notesLoader.js';
import FileIcon from './FileIcon.jsx';

// folder/file names are shown exactly as they exist on disk, no reformatting

function TreeNode({ node, depth }) {
  const location = useLocation();

  if (node.type === 'file') {
    const isActive = location.pathname === `/n${node.path}`;
    return (
      <Link
        to={`/n${node.path}`}
        className={`tree-file${isActive ? ' active' : ''}`}
      >
        <FileIcon ext={node.ext} className="file-icon" />
        <span className="tree-file-name">{node.title}</span>
      </Link>
    );
  }

  const entries = Object.values(node.children).sort((a, b) => {
    // folders before files, then alphabetical
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <details className="tree-folder" open={depth < 1}>
      <summary>
        <span className="caret">▸</span>
        {node.name}
      </summary>
      <div className="tree-children">
        {entries.map((child) => (
          <TreeNode
            key={child.path || child.name}
            node={child}
            depth={depth + 1}
          />
        ))}
      </div>
    </details>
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
  const topLevel = Object.values(notesTree.children).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return (
    <aside
      className={`sidebar${mobileOpen ? ' is-open' : ''}${
        collapsed ? ' is-collapsed' : ''
      }`}
    >
      <div className="sidebar-header">
        <div className="sidebar-header-row">
          <div>
            {/* "Notes" now links back to the home page */}
            <Link to="/" className="sidebar-header-link">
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
        {topLevel.map((node) => (
          <TreeNode key={node.name} node={node} depth={0} />
        ))}
      </nav>
      <div className="sidebar-footer">
        <div className="footer-line">
          Contact{' '}
          <Link to="/contact" className="footer-name-btn">
            Satvik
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
