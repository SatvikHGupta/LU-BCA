import { Link } from 'react-router-dom';
import BreadcrumbNav from './BreadcrumbNav.jsx';
import FileIcon from './FileIcon.jsx';
import {
  formatDirectCount,
  getNodeAncestors,
} from '../lib/notesLoader.js';
import { preloadNote } from '../lib/preload.js';
import {
  ACCENTS,
  getFileAccent,
  getFolderAccent,
  getFolderBadgeLabel,
} from '../lib/themeAccents.js';

function sortChildren(children) {
  return Object.values(children).sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });
}

function FolderGlyph({ folderName }) {
  if (/^PYQs?$/i.test(folderName)) {
    return (
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M5 3.5h7l3.5 3.5v9.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" />
        <path d="M12 3.5V7h3.5M7 10.5h6M7 13.5h4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.6l1.7 1.8H16a1.5 1.5 0 0 1 1.5 1.5v7.2A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9Z" />
    </svg>
  );
}

function blockVars(acc) {
  return {
    '--block-accent': acc.hex,
    '--block-rgb': acc.rgb,
  };
}

export default function FolderExplorer({ folder }) {
  const isRoot = !folder.parent;
  const parentAncestors = folder.parent ? getNodeAncestors(folder.parent) : [];
  const entries = sortChildren(folder.children);
  const folders = entries.filter((item) => item.type === 'folder');
  const files = entries.filter((item) => item.type === 'file');
  const headerAccent = isRoot ? ACCENTS.brass : getFolderAccent(folder);

  return (
    <div className="folder-explorer">
      <div className="folder-explorer-inner">
        {isRoot ? (
          <div className="explorer-eyebrow">Browse Streams</div>
        ) : (
          <BreadcrumbNav
            ancestors={parentAncestors}
            backTo={folder.parent.route}
            backLabel={folder.parent.name}
          />
        )}

        <header className="explorer-header">
          <h1>{isRoot ? 'Select Your Stream' : folder.name}</h1>
          <span className="explorer-count-pill" style={blockVars(headerAccent)}>
            {formatDirectCount(folder)}
          </span>
        </header>

        {entries.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">§</div>
            <div>
              No notes found yet. Drop stream folders into <code>/notes</code>{' '}
              and rebuild, or{' '}
              <Link to="/contact" className="footer-name-btn">
                contact Satvik
              </Link>
              .
            </div>
          </div>
        ) : (
          <>
            {folders.length > 0 && (
              <section className="explorer-section">
                {files.length > 0 && (
                  <div className="explorer-section-label">Folders</div>
                )}
                <div className="explorer-grid">
                  {folders.map((child, idx) => {
                    const acc = getFolderAccent(child, idx);
                    return (
                      <Link
                        key={child.path}
                        to={child.route}
                        className="explorer-block"
                        style={blockVars(acc)}
                      >
                        <span className="explorer-block-stripe" aria-hidden="true" />
                        <div className="explorer-block-main">
                          <div className="explorer-block-icon" aria-hidden="true">
                            <FolderGlyph folderName={child.name} />
                          </div>
                          <div className="explorer-block-meta">
                            <div className="explorer-block-title" title={child.name}>
                              {child.name}
                            </div>
                            <div className="explorer-block-sub">
                              <span className="explorer-block-tag">
                                {getFolderBadgeLabel(child)}
                              </span>
                              <span className="explorer-block-count">
                                {formatDirectCount(child)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="explorer-block-arrow" aria-hidden="true">
                          →
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {files.length > 0 && (
              <section className="explorer-section">
                {folders.length > 0 && (
                  <div className="explorer-section-label">Files</div>
                )}
                <div className="explorer-grid">
                  {files.map((child) => {
                    const acc = getFileAccent(child.ext);
                    return (
                      <Link
                        key={child.path}
                        to={child.route}
                        className="explorer-block"
                        style={blockVars(acc)}
                        onPointerEnter={() => preloadNote(child)}
                        onFocus={() => preloadNote(child)}
                      >
                        <span className="explorer-block-stripe" aria-hidden="true" />
                        <div className="explorer-block-main">
                          <div className="explorer-block-icon" aria-hidden="true">
                            <FileIcon ext={child.ext} className="file-icon" />
                          </div>
                          <div className="explorer-block-meta">
                            <div className="explorer-block-title" title={child.title}>
                              {child.title}
                            </div>
                            <div className="explorer-block-sub">
                              <span className="explorer-block-tag explorer-block-tag--ext">
                                {child.ext}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="explorer-block-arrow explorer-block-arrow--open">
                          Open
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
