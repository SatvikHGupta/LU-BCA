// text formats: loaded eagerly as raw strings (cheap, needed for search)
const textModules = import.meta.glob('/notes/**/*.{md,txt}', {
  eager: true,
  query: '?raw',
  import: 'default',
});

// binary formats: loaded lazily as URLs, only fetched when a user opens one
const binaryModules = import.meta.glob(
  '/notes/**/*.{pdf,docx,png,jpg,jpeg,gif,webp,svg}',
  {
    query: '?url',
    import: 'default',
  }
);

function extOf(path) {
  return path.split('.').pop().toLowerCase();
}

function titleFromFilename(path) {
  // exact filename as it sits on disk, extension stripped only
  return path.split('/').pop().replace(/\.[^.]+$/, '');
}

// build the flat list of every note, text content pre-loaded where cheap
function buildFileList() {
  const files = [];

  for (const path in textModules) {
    files.push({
      path,
      ext: extOf(path),
      title: titleFromFilename(path),
      content: textModules[path], // already the raw string
      loadUrl: null, // not needed, we already have content
    });
  }

  for (const path in binaryModules) {
    files.push({
      path,
      ext: extOf(path),
      title: titleFromFilename(path),
      content: null,
      loadUrl: binaryModules[path], // async fn, call to get a URL
    });
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}

function buildTree(files) {
  const root = { name: 'notes', type: 'folder', children: {} };

  for (const file of files) {
    const segments = file.path.replace(/^\/notes\//, '').split('/');
    let node = root;

    segments.forEach((segment, i) => {
      const isLeaf = i === segments.length - 1;
      if (isLeaf) {
        node.children[segment] = { type: 'file', name: segment, ...file };
      } else {
        if (!node.children[segment]) {
          node.children[segment] = {
            name: segment,
            type: 'folder',
            children: {},
          };
        }
        node = node.children[segment];
      }
    });
  }

  return root;
}

export const allFiles = buildFileList();
export const notesTree = buildTree(allFiles);

export function findFileByPath(path) {
  return allFiles.find((f) => f.path === path);
}
