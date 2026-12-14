// standard vite/react bootstrap
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { findFileByPath, notePathnameToFilePath } from './lib/notesLoader.js';
import { preloadNote } from './lib/preload.js';
import './index.css';

// When opening a note URL directly (refresh or new window/tab), kick off chunk
// and content loading in parallel with React's initial render.
const initialPath = notePathnameToFilePath(window.location.pathname);
if (initialPath) {
  preloadNote(findFileByPath(initialPath));
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
