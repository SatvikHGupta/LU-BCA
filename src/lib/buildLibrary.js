// pure tree/route builder: app and vite build must produce identical routes
const TEXT_EXTS = new Set(['md', 'txt']);

function titleFromFilename(path) {
  // exact filename as it sits on disk, extension stripped only
  return path.split('/').pop().replace(/\.[^.]+$/, '');
}

function slugifySegment(text) {
  return text
    .replace(/#/g, 'sharp')
    .replace(/&/g, 'and')
    .replace(/[^a-zA-Z0-9._+-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function assignUniqueRoute(baseRoute, usedRoutes, isFile = false) {
  let candidate = baseRoute;
  if (!usedRoutes.has(candidate)) {
    usedRoutes.add(candidate);
    return candidate;
  }

  let stem = candidate;
  let ext = '';
  if (isFile) {
    const slash = candidate.lastIndexOf('/');
    const dot = candidate.lastIndexOf('.');
    if (dot > slash + 1) {
      stem = candidate.slice(0, dot);
      ext = candidate.slice(dot);
    }
  }

  let n = 2;
  do {
    candidate = `${stem}-${n}${ext}`;
    n++;
  } while (usedRoutes.has(candidate));

  usedRoutes.add(candidate);
  return candidate;
}

function computeDirectCounts(folder) {
  const direct = Object.values(folder.children);
  let directFolderCount = 0;
  let directFileCount = 0;

  for (const child of direct) {
    if (child.type === 'folder') {
      directFolderCount++;
      computeDirectCounts(child);
    } else {
      directFileCount++;
    }
  }

  folder.directFolderCount = directFolderCount;
  folder.directFileCount = directFileCount;
}

export function buildLibrary(manifest, loadText) {
  const sortedManifest = [...manifest].sort((a, b) =>
    a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' })
  );

  const root = {
    name: 'Streams',
    path: '/notes',
    route: '/',
    type: 'folder',
    parent: null,
    children: {},
    directFolderCount: 0,
    directFileCount: 0,
  };

  const usedRoutes = new Set(['/', '/contact']);
  const folderRouteMap = new Map([['/', root]]);
  const folderPathMap = new Map([['/notes', root]]);
  const files = [];

  for (const entry of sortedManifest) {
    const segments = entry.path.replace(/^\/notes\//, '').split('/');
    let cur = root;
    let currentPath = '/notes';

    segments.forEach((segment, i) => {
      currentPath += `/${segment}`;
      const isLeaf = i === segments.length - 1;

      if (isLeaf) {
        const dot = segment.lastIndexOf('.');
        const stem = dot > 0 ? segment.slice(0, dot) : segment;
        const extWithDot = dot > 0 ? segment.slice(dot).toLowerCase() : '';
        const cleanStem = slugifySegment(stem) || 'note';
        const baseRoute = `${cur.route === '/' ? '' : cur.route}/${cleanStem}${extWithDot}`;
        const route = assignUniqueRoute(baseRoute, usedRoutes, true);
        const isText = TEXT_EXTS.has(entry.ext);

        const fileNode = {
          type: 'file',
          name: segment,
          path: entry.path,
          route,
          ext: entry.ext,
          title: titleFromFilename(entry.path),
          assetUrl: entry.url,
          parent: cur,
          loadContent: isText ? (signal) => loadText(fileNode, signal) : null,
          loadUrl: async () => entry.url,
        };

        cur.children[segment] = fileNode;
        files.push(fileNode);
      } else {
        if (!cur.children[segment]) {
          const cleanFolder = slugifySegment(segment) || 'folder';
          const baseRoute = `${cur.route === '/' ? '' : cur.route}/${cleanFolder}`;
          const route = assignUniqueRoute(baseRoute, usedRoutes, false);

          const folderNode = {
            type: 'folder',
            name: segment,
            path: currentPath,
            route,
            parent: cur,
            children: {},
            directFolderCount: 0,
            directFileCount: 0,
          };

          cur.children[segment] = folderNode;
          folderRouteMap.set(route, folderNode);
          folderPathMap.set(currentPath, folderNode);
        }
        cur = cur.children[segment];
      }
    });
  }

  computeDirectCounts(root);

  return { root, files, folderRouteMap, folderPathMap };
}

