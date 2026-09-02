// full-text search for md/txt (content indexed), title-only for pdf/docx since their text isn't extracted at build time
import { useMemo, useState } from 'react';
import Fuse from 'fuse.js';
import { Link } from 'react-router-dom';
import { allFiles } from '../lib/notesLoader.js';

export default function SearchBar() {
  const [query, setQuery] = useState('');

  const fuse = useMemo(
    () =>
      new Fuse(allFiles, {
        keys: [
          { name: 'title', weight: 0.6 },
          { name: 'content', weight: 0.4 },
          { name: 'path', weight: 0.2 },
        ],
        threshold: 0.25,
        ignoreLocation: true,
        minMatchCharLength: 2,
      }),
    []
  );

  const results = query.trim() ? fuse.search(query).slice(0, 12) : [];

  return (
    <div>
      <div className="search-box">
        <input
          type="text"
          placeholder="Search notes..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {query.trim() && (
        <div className="search-results">
          {results.length === 0 && (
            <div className="search-empty">No matches.</div>
          )}
          {results.map(({ item }) => (
            <Link
              key={item.path}
              to={`/n${item.path}`}
              className="search-result"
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
