import { allFiles } from '../lib/notesLoader.js';

export default function Home() {
  return (
    <div className="empty-state">
      <div className="glyph">§</div>
      <div>
        {allFiles.length} files indexed. Pick one from the sidebar, or search.
      </div>
    </div>
  );
}
