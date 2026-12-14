// Theme-matched ink-and-brass color accents for folder/file blocks & sidebar markers
export const ACCENTS = {
  brass:   { hex: '#e0a458', rgb: '224, 164, 88' },
  coral:   { hex: '#e0645c', rgb: '224, 100, 92' },
  sky:     { hex: '#5b9bd5', rgb: '91, 155, 213' },
  violet:  { hex: '#b57edc', rgb: '181, 126, 220' },
  emerald: { hex: '#5cb85c', rgb: '92, 184, 92' },
  amber:   { hex: '#d19a66', rgb: '209, 154, 102' },
};

const STREAM_PALETTE = {
  'BCA Core':            ACCENTS.brass,
  'BCA AI & ML':         ACCENTS.violet,
  'BCA Cloud Computing': ACCENTS.sky,
  'BCA Cyber Security':  ACCENTS.coral,
  'BCA Data Science':    ACCENTS.emerald,
};

const EXT_PALETTE = {
  pdf:  ACCENTS.coral,
  docx: ACCENTS.sky,
  md:   ACCENTS.violet,
  txt:  ACCENTS.amber,
  png:  ACCENTS.emerald,
  jpg:  ACCENTS.emerald,
  jpeg: ACCENTS.emerald,
  gif:  ACCENTS.emerald,
  webp: ACCENTS.emerald,
  svg:  ACCENTS.emerald,
};

const ROTATION = [
  ACCENTS.brass,
  ACCENTS.sky,
  ACCENTS.emerald,
  ACCENTS.violet,
  ACCENTS.coral,
];

function hashName(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getFolderAccent(folder, index = 0) {
  if (!folder) return ACCENTS.brass;
  if (STREAM_PALETTE[folder.name]) return STREAM_PALETTE[folder.name];
  if (/^PYQs?$/i.test(folder.name)) return ACCENTS.coral;
  if (/^Notes$/i.test(folder.name)) return ACCENTS.brass;

  const semMatch = folder.name.match(/^Semester\s+(\d+)/i);
  if (semMatch) {
    const semIdx = Math.max(0, Number(semMatch[1]) - 1);
    return ROTATION[semIdx % ROTATION.length];
  }

  // Fallback for unknown stream names or subjects: consistent deterministic color
  return ROTATION[(hashName(folder.name) + index) % ROTATION.length];
}

export function getFileAccent(ext) {
  return EXT_PALETTE[ext] || ACCENTS.brass;
}

export function getFolderBadgeLabel(folder) {
  if (!folder || !folder.parent) return 'All';
  if (folder.parent.route === '/') return 'Stream';
  const semMatch = folder.name.match(/^Semester\s+(\d+)/i);
  if (semMatch) return `Sem ${semMatch[1]}`;
  if (/^PYQs?$/i.test(folder.name)) return 'PDFs Only';
  if (/^Notes$/i.test(folder.name)) return 'Subjects';
  return 'Subject';
}
