import FolderExplorer from '../components/FolderExplorer.jsx';
import { notesTree } from '../lib/notesLoader.js';

export default function Home() {
  return <FolderExplorer folder={notesTree} />;
}
