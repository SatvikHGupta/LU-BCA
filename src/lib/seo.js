// per-route titles derived from folder and file names, shared by prerender and client
export const SITE_NAME = 'LU BCA Notes';
const UNI = 'Lucknow University';

const STREAMS = [
  [/^ai/i, 'BCA AI/ML', ['BCA AI ML', 'Artificial Intelligence', 'Machine Learning']],
  [/cyber/i, 'BCA Cyber Security', ['BCA Cyber Security']],
  [/data.?science/i, 'BCA Data Science', ['BCA Data Science']],
  [/^iot/i, 'BCA IoT', ['BCA IoT', 'Internet of Things']],
  [/core/i, 'BCA', ['BCA Core']],
];
const ABBR = {
  'database management system': 'DBMS', 'database management systems': 'DBMS', 'operating system': 'OS',
  'data structure': 'DS', 'data structure using c': 'DS', 'data structures using c': 'DS', 'computer network': 'CN',
  'software engineering': 'SE', 'design and analysis of algorithm': 'DAA', 'object oriented programming using java': 'OOP',
  'artificial intelligence': 'AI', 'machine learning': 'ML', 'discrete mathematical structures': 'DMS',
  'computer graphics': 'CG', 'software project management': 'SPM', 'data mining and data warehousing': 'DMDW',
  'indian knowledge system': 'IKS',
};
const BASE = [UNI, 'LU BCA', 'BCA NEP', 'BCA notes', 'BCA previous year question papers', 'semester notes'];

const clean = (name) => name.replace(/\.[a-z0-9]+$/i, '').trim();

// ancestors from stream down to the node
const chain = (node) => {
  const out = [];
  for (let n = node; n?.parent; n = n.parent) out.unshift(n);
  return out;
};

const streamOf = (node) => STREAMS.find(([re]) => re.test(chain(node)[0]?.name || ''));

export function keywordsFor(node) {
  const words = node?.parent ? streamOf(node)?.[2] || [] : STREAMS.flatMap((s) => s[2]);
  return [...BASE, ...words];
}

const subjectOf = (folder) => {
  const name = folder.replace(/^(V?\d+|GE)\s+/i, '');
  const short = ABBR[name.toLowerCase()];
  return short ? `${name} (${short})` : name;
};

// exam papers, notices and patterns: "C-2024 midsem 1", "C-OLD course maths"
function examTitle(raw, course) {
  const year = raw.match(/20\d\d/)?.[0] || '';
  const mid = raw.match(/midsem\s*([\d&]+)/i)?.[1];
  const exam = mid ? `Mid Sem ${mid}` : /endsem/i.test(raw) ? 'End Sem' : '';
  const join = (...parts) => parts.filter(Boolean).join(' ');
  if (/notice/i.test(raw)) return join(course, exam, 'Exam Notice', year);
  if (/pattern/i.test(raw)) return join(course, exam, 'Exam Pattern (NEP)');
  const old = /\bold\b/i.test(raw);
  const extra = raw.match(/OLD course\s+(?!PYQ)(.+)$/i)?.[1];
  return join(course, extra, 'Previous Year Question Paper', year, exam && `(${exam})`, old && '- Old Course');
}

function describe(node) {
  const parts = chain(node);
  const course = `${UNI} ${streamOf(node)?.[1] || `BCA ${parts[0].name}`}`;
  const semester = parts.find((n) => /^semester\s*\d/i.test(n.name))?.name.match(/\d+/)[0];
  const sem = semester ? `Sem ${semester}` : '';
  const at = [course, sem].filter(Boolean).join(' ');
  const raw = clean(node.name);
  const inPyqs = parts.some((n) => /^pyqs$/i.test(n.name) && n !== node);
  const folder = parts.find((n) => n.type !== 'file' && /^(V?\d+|GE)\s+\D/i.test(n.name));
  const subject = folder ? subjectOf(folder.name) : '';

  if (node.type !== 'file') {
    if (parts.length === 1) return [`${course} Notes, Syllabus and PYQ`, `${course} NEP semester wise notes, syllabus and previous year question papers.`];
    if (node === folder) return [`${subject} Notes - ${at}`, `Unit wise ${subject} notes and exam revision for ${at}.`];
    if (/^pyqs$/i.test(node.name)) return [`${at} PYQ - Previous Year Question Papers`, `${at} previous year question papers: mid sem and end sem PDF download.`];
    if (/^notes$/i.test(node.name)) return [`${at} Unit Wise Notes`, `Subject and unit wise notes for ${at}.`];
    const hasPyq = Object.values(node.children || {}).some((c) => /^pyqs$/i.test(c.name));
    return [`${at} Notes${hasPyq ? ' and PYQ' : ''}`, `${at} subject wise notes${hasPyq ? ' and previous year question papers' : ''}.`];
  }

  const action = /\.pdf$/i.test(node.name) ? 'PDF download' : 'read online or download';
  const syllabus = raw.match(/syllabus\s+(semester|year)\s*(\d+)/i);
  if (syllabus) {
    const title = `${course} Syllabus ${syllabus[1]} ${syllabus[2]}`;
    return [title, `${title} (NEP), ${action}.`];
  }
  if (inPyqs || /pattern/i.test(raw)) {
    const title = examTitle(raw, at);
    return [title, `${title}, ${action}.`];
  }

  // strip the "CORE-101" style prefix but keep it searchable in the description
  const code = raw.match(/^[A-Z]+-(V?\d+|GE)\b/)?.[0] || '';
  const rest = raw.slice(code.length).trim();
  const unit = rest.match(/^(Unit|Module)\s+(\w+)\s*-\s*(.+)$/i);
  const label = unit ? `${unit[1]} ${unit[2]} Notes: ${unit[3]}` : rest;
  const title = [subject, label].filter(Boolean).join(' ') + ` - ${at}`;
  return [title, `${subject} ${label}${code ? ` (${code})` : ''}. ${at} NEP notes, ${action}.`.trim()];
}

export function seoFor(node, pathname = '/') {
  if (pathname === '/contact') {
    return { title: `Contact | ${SITE_NAME}`, description: 'Send corrections, notes or PYQs for LU BCA semesters.' };
  }
  if (pathname === '/about') {
    return {
      title: `About ${SITE_NAME} - ${UNI} BCA Notes and PYQ Index`,
      description: `Full index of ${UNI} BCA NEP notes, syllabus and previous year question papers for Core, AI/ML, Cyber Security, Data Science and IoT.`,
    };
  }
  if (!node) return { title: `Not found | ${SITE_NAME}`, description: 'This page does not exist.', noindex: true };
  if (!node.parent) {
    return {
      title: `${UNI} BCA Notes and PYQ (NEP) | ${SITE_NAME}`,
      description: `Free ${UNI} BCA NEP notes, syllabus and PYQ. Read in your browser and share a link instead of forwarding PDFs on WhatsApp.`,
    };
  }
  const [title, description] = describe(node);
  return { title: `${title} | ${SITE_NAME}`, description };
}
