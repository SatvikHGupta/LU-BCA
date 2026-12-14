// full-text search for md/txt (content loaded lazily from search-index.json),
// title-only for pdf/docx since their text isn't extracted at build time
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { allFiles, findFileByPath, pathToNoteRoute } from '../lib/notesLoader.js';
import { preloadNote } from '../lib/preload.js';

let fusePromise = null;

function loadFuseIndex() {
  if (!fusePromise) {
    const indexUrl = `${import.meta.env.BASE_URL}search-index.json`;
    fusePromise = Promise.all([
      import('fuse.js').then((m) => m.default),
      fetch(indexUrl)
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
    ])
      .then(([Fuse, indexEntries]) => {
        const contentByPath = new Map(
          Array.isArray(indexEntries)
            ? indexEntries.map((e) => [e.path, e.content])
            : []
        );
        const docs = allFiles.map((file) => ({
          path: file.path,
          title: file.title,
          content: contentByPath.get(file.path) ?? null,
        }));
        return new Fuse(docs, {
          keys: [
            { name: 'title', weight: 0.6 },
            { name: 'content', weight: 0.4 },
            { name: 'path', weight: 0.2 },
          ],
          threshold: 0.25,
          ignoreLocation: true,
          minMatchCharLength: 2,
        });
      })
      .catch((err) => {
        // allow retrying if a transient network failure occurred
        fusePromise = null;
        throw err;
      });
  }
  return fusePromise;
}

export default function SearchBar() {
  const [query, setQuery] = useState('');
  const [fuse, setFuse] = useState(null);
  const inputRef = useRef(null);

  const ensureIndexLoaded = () => {
    if (fuse) return;
    loadFuseIndex()
      .then((instance) => setFuse(() => instance))
      .catch(() => {});
  };

  useEffect(() => {
    if (query.trim() && !fuse) {
      ensureIndexLoaded();
    }
  }, [query, fuse]);

  const trimmed = query.trim();
  let results = [];
  if (trimmed) {
    if (fuse) {
      results = fuse.search(trimmed).slice(0, 12).map((r) => r.item);
    } else {
      const q = trimmed.toLowerCase();
      results = allFiles
        .filter(
          (f) =>
            f.title.toLowerCase().includes(q) ||
            f.path.toLowerCase().includes(q)
        )
        .slice(0, 12);
    }
  }

  return (
    <div>
      <div className="search-box">
        <input
          ref={inputRef}
          type="text"
          placeholder="Search notes..."
          value={query}
          onFocus={ensureIndexLoaded}
          onChange={(e) => {
            ensureIndexLoaded();
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('');
          }}
        />
        {query.length > 0 && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            title="Clear search"
          >
            ✕
          </button>
        )}
      </div>
      {trimmed && (
        <div className="search-results">
          {results.length === 0 && (
            <div className="search-empty">
              {fuse ? 'No matches.' : 'Searching...'}
            </div>
          )}
          {results.map((item) => (
            <Link
              key={item.path}
              to={pathToNoteRoute(item.path)}
              className="search-result"
              onPointerEnter={() => preloadNote(findFileByPath(item.path))}
              onFocus={() => preloadNote(findFileByPath(item.path))}
              onClick={() => setQuery('')}
            >
              {item.title}
              <span className="path">{item.path.replace('/notes/', '')}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
