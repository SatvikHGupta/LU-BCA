// small, dependency-free per-extension icon — color is the primary signal,
// shape only splits into "document" vs "image" since that's the real distinction
// notes come in (text-based files vs pictures)
const COLORS = {
  pdf: '#e0645c',
  docx: '#5b9bd5',
  md: '#b57edc',
  txt: '#9aa1b1',
  png: '#5cb85c',
  jpg: '#5cb85c',
  jpeg: '#5cb85c',
  gif: '#5cb85c',
  webp: '#5cb85c',
  svg: '#5cb85c',
};

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']);

export default function FileIcon({ ext, className }) {
  const color = COLORS[ext] || '#9aa1b1';

  if (IMAGE_EXTS.has(ext)) {
    return (
      <svg
        className={className}
        viewBox="0 0 16 16"
        width="14"
        height="14"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="2.5"
          width="13"
          height="11"
          rx="1.6"
          fill="none"
          stroke={color}
          strokeWidth="1.15"
        />
        <circle cx="5.1" cy="6" r="1.15" fill={color} />
        <path
          d="M2.1 12.3 5.6 8.1l2.5 2.7L11 7.2l2.9 5.1"
          fill="none"
          stroke={color}
          strokeWidth="1.15"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // generic document w/ folded corner + text lines, for pdf/docx/md/txt/etc
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        d="M3.5 1.5h6l3 3v10a.5.5 0 0 1-.5.5h-8.5a.5.5 0 0 1-.5-.5v-12a.5.5 0 0 1 .5-.5Z"
        fill="none"
        stroke={color}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 1.5v3h3"
        fill="none"
        stroke={color}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path
        d="M5.3 8h5.4M5.3 10.2h5.4M5.3 12.4h3.2"
        stroke={color}
        strokeWidth="1"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
