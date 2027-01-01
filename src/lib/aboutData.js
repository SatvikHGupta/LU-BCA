// one data source for the React page and the prerendered HTML, so bots and people see the same thing
const LABELS = [
  [/^ai/i, 'BCA AI/ML'], [/cyber/i, 'BCA Cyber Security'], [/data.?science/i, 'BCA Data Science'],
  [/^iot/i, 'BCA IoT'], [/core/i, 'BCA (Core)'],
];
const sort = (node) => Object.values(node.children || {}).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
const link = (n) => ({ href: n.route, text: n.name.replace(/\.[a-z0-9]+$/i, '') });

// every folder with direct files becomes one titled list
function groups(node, trail, out) {
  const kids = sort(node);
  const files = kids.filter((c) => c.type === 'file');
  if (files.length) out.push({ title: trail.join(' - '), href: node.route, links: files.map(link) });
  for (const c of kids) {
    if (c.type !== 'file') groups(c, [...trail, c.name], out);
  }
  return out;
}

export function aboutData(root) {
  const streams = sort(root)
    .filter((n) => n.type !== 'file')
    .map((n) => {
      const name = LABELS.find(([re]) => re.test(n.name))?.[1] || n.name;
      return { name, href: n.route, groups: groups(n, [name], []) };
    });
  const all = streams.flatMap((s) => s.groups.flatMap((g) => g.links.map((l) => ({ ...l, group: g.title }))));
  const pyqs = all.filter((l) => /PYQ/i.test(l.group)).length;
  const names = streams.map((s) => s.name).join(', ');
  return {
    heading: 'Lucknow University BCA notes, syllabus and previous year question papers',
    intro: `LU BCA Notes is a free, non-commercial, student-run viewer for Lucknow University BCA NEP study material: ${all.length} files, including ${pyqs} files in the PYQ folders. It is not an official Lucknow University website.`,
    faq: [
      ['Why use this instead of WhatsApp PDFs?', 'Everything is sorted by stream, semester and subject. Open a file in the browser and share its link, with no searching through old group chats.'],
      ['Do I need to pay or log in?', 'No. It is free and needs no account.'],
      ['Which BCA streams are covered?', `${names}.`],
      ['Where are the Lucknow University BCA previous year question papers?', 'Open a stream below and pick the PYQs list for your semester. Not every semester has papers yet.'],
      ['Where is the BCA NEP syllabus?', 'The syllabus PDFs are listed first under each stream.'],
      ['How can I contribute or report a mistake?', 'Use the contact page.'],
    ],
    streams,
  };
}
