import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { seoPlugin } from './seo-plugin.js';

const TEXT_EXTS = new Set(['md', 'txt']);
const SUPPORTED_EXTS = new Set([
  'md',
  'txt',
  'pdf',
  'docx',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
]);

const MIME_TYPES = {
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

function scanNotes(rootDir) {
  const notesDir = path.join(rootDir, 'notes');
  if (!fs.existsSync(notesDir)) return [];

  const entries = [];
  function walk(dir) {
    const items = fs.readdirSync(dir, { withFileTypes: true });
    for (const item of items) {
      const fullPath = path.join(dir, item.name);
      if (item.isDirectory()) {
        walk(fullPath);
      } else if (item.isFile()) {
        const ext = path.extname(item.name).slice(1).toLowerCase();
        if (!SUPPORTED_EXTS.has(ext)) continue;
        const relPath = '/' + path.relative(rootDir, fullPath).split(path.sep).join('/');
        entries.push({ fullPath, relPath, ext, filename: item.name });
      }
    }
  }

  walk(notesDir);
  entries.sort((a, b) =>
    a.relPath.localeCompare(b.relPath, undefined, { numeric: true, sensitivity: 'base' })
  );
  return entries;
}

function buildAssetFileName(entry, data = fs.readFileSync(entry.fullPath)) {
  const hash = crypto
    .createHash('sha256')
    .update(entry.relPath)
    .update(data)
    .digest('hex')
    .slice(0, 8);
  const stem = path
    .basename(entry.filename, path.extname(entry.filename))
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'note';
  return `assets/${stem}-${hash}.${entry.ext}`;
}

function notesPlugin() {
  const virtualId = 'virtual:notes-manifest';
  const resolvedVirtualId = '\0' + virtualId;
  let rootDir = process.cwd();
  let base = '/';
  let isBuild = false;

  return {
    name: 'lu-bca-notes-loader',
    configResolved(config) {
      rootDir = config.root;
      base = config.base || '/';
      isBuild = config.command === 'build';
    },
    resolveId(id) {
      if (id === virtualId) return resolvedVirtualId;
    },
    load(id) {
      if (id !== resolvedVirtualId) return;
      const prefix = base.endsWith('/') ? base : `${base}/`;
      const entries = scanNotes(rootDir);
      const manifest = entries.map((entry) => ({
        path: entry.relPath,
        ext: entry.ext,
        url: isBuild
          ? prefix + buildAssetFileName(entry)
          : `${prefix}__notes${entry.relPath.split('/').map(encodeURIComponent).join('/')}`,
      }));
      return `export default ${JSON.stringify(manifest)};`;
    },
    configureServer(server) {
      const prefix = base.endsWith('/') ? base : `${base}/`;
      const notesPrefix = `${prefix}__notes/`;
      const searchRoute = `${prefix}search-index.json`;
      const notesDir = path.join(rootDir, 'notes');

      // Reload manifest if files are added/removed in /notes during dev
      const invalidateManifest = (changedPath) => {
        if (!changedPath.startsWith(notesDir + path.sep)) return;
        const mod = server.moduleGraph.getModuleById(resolvedVirtualId);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        }
      };
      server.watcher.on('add', invalidateManifest);
      server.watcher.on('unlink', invalidateManifest);

      server.middlewares.use((req, res, next) => {
        const reqPath = req.url?.split('?')[0];
        if (!reqPath) return next();

        if (reqPath === searchRoute) {
          const entries = scanNotes(rootDir).filter((e) => TEXT_EXTS.has(e.ext));
          const index = entries.map((e) => ({
            path: e.relPath,
            content: fs.readFileSync(e.fullPath, 'utf8'),
          }));
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(index));
          return;
        }

        if (reqPath.startsWith(notesPrefix)) {
          const relDecoded = reqPath
            .slice(notesPrefix.length)
            .split('/')
            .map((s) => {
              try {
                return decodeURIComponent(s);
              } catch {
                return s;
              }
            })
            .join('/');
          const target = path.resolve(rootDir, relDecoded);
          if (
            !target.startsWith(notesDir + path.sep) ||
            !fs.existsSync(target) ||
            !fs.statSync(target).isFile()
          ) {
            res.statusCode = 404;
            res.end('Not found');
            return;
          }
          const ext = path.extname(target).slice(1).toLowerCase();
          res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-store');
          fs.createReadStream(target).pipe(res);
          return;
        }

        next();
      });
    },
    generateBundle() {
      const entries = scanNotes(rootDir);
      const searchIndex = [];

      for (const entry of entries) {
        const source = fs.readFileSync(entry.fullPath);
        this.emitFile({
          type: 'asset',
          fileName: buildAssetFileName(entry, source),
          source,
        });
        if (TEXT_EXTS.has(entry.ext)) {
          searchIndex.push({
            path: entry.relPath,
            content: source.toString('utf8'),
          });
        }
      }

      this.emitFile({
        type: 'asset',
        fileName: 'search-index.json',
        source: JSON.stringify(searchIndex),
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    notesPlugin(),
    seoPlugin((root) => scanNotes(root).map((e) => ({ ...e, url: `/${buildAssetFileName(e)}` }))),
  ],
  build: {
    // Prevent small files (<4 KB) from being inlined as data: URLs, which
    // browsers often block when opened in a new tab.
    assetsInlineLimit: 0,
  },
});
