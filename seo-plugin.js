// prerenders one HTML file per route, plus sitemap.xml and robots.txt
import { buildLibrary } from './src/lib/buildLibrary.js';
import { aboutData } from './src/lib/aboutData.js';
import { SITE_NAME, keywordsFor, seoFor } from './src/lib/seo.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// assistants may fetch (they get the teaser), training and SEO bots may not
const ROBOTS = 'User-agent: *\nAllow: /\n\nUser-agent: ChatGPT-User\nUser-agent: OAI-SearchBot\nUser-agent: Claude-User\nUser-agent: Claude-SearchBot\nUser-agent: PerplexityBot\nUser-agent: Perplexity-User\nUser-agent: MistralAI-User\nUser-agent: DuckAssistBot\nUser-agent: meta-externalfetcher\nUser-agent: Amzn-User\nUser-agent: YouBot\nAllow: /\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: anthropic-ai\nUser-agent: Claude-Web\nUser-agent: CCBot\nUser-agent: Bytespider\nUser-agent: Amazonbot\nUser-agent: meta-externalagent\nUser-agent: FacebookBot\nUser-agent: cohere-ai\nUser-agent: cohere-training\nUser-agent: Diffbot\nUser-agent: AI2Bot\nUser-agent: MistralAI-Training\nUser-agent: ImagesiftBot\nUser-agent: Omgilibot\nUser-agent: Timpibot\nUser-agent: ExaBot\nUser-agent: ExaSearchBot\nUser-agent: AhrefsBot\nUser-agent: SemrushBot\nUser-agent: MJ12bot\nUser-agent: DotBot\nUser-agent: DataForSeoBot\nUser-agent: BLEXBot\nUser-agent: PetalBot\nUser-agent: Google-Extended\nUser-agent: Applebot-Extended\nDisallow: /\n';

export function seoPlugin(scan) {
  let root;
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'lu-bca.vercel.app';
  const site = (process.env.SITE_URL || (domain ? `https://${domain}` : '')).replace(/\/$/, '');

  const head = (node, path) => {
    const { title, description } = seoFor(node, path);
    const url = site + path;
    const tags = [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(description)}">`,
      `<meta name="keywords" content="${esc(keywordsFor(node).join(', '))}">`,
      `<meta name="robots" content="index,follow,max-image-preview:large">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:site_name" content="${SITE_NAME}">`,
      `<meta property="og:locale" content="en_IN">`,
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(description)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
    ];
    if (!site) return tags.join('\n');
    const crumbs = [];
    for (let n = node; n?.parent; n = n.parent) crumbs.unshift(n);
    const graph = [
      !node?.parent && path === '/' && { '@type': 'WebSite', name: SITE_NAME, url: site + '/', inLanguage: 'en-IN', alternateName: 'Lucknow University BCA Notes', keywords: keywordsFor(node).join(', ') },
      crumbs.length && {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((n, i) => ({ '@type': 'ListItem', position: i + 1, name: n.title || n.name, item: site + n.route })),
      },
      node?.type === 'file' && { '@type': 'LearningResource', name: node.title, description, url, isAccessibleForFree: true, keywords: keywordsFor(node).join(', '), educationalLevel: 'Undergraduate', inLanguage: 'en' },
    ].filter(Boolean);
    tags.push(
      `<link rel="canonical" href="${esc(url)}">`,
      `<meta property="og:url" content="${esc(url)}">`,
      `<meta property="og:image" content="${site}/og.png">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
    );
    if (graph.length) {
      const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
      tags.push(`<script type="application/ld+json">${ld}</script>`);
    }
    return tags.join('\n');
  };

  // crawlable links for bots that don't run JS
  const body = (node, path) => {
    const h1 = seoFor(node, path).title.split(' | ')[0];
    const links = Object.values(node?.children || {})
      .map((c) => `<li><a href="${esc(c.route)}">${esc(c.title || c.name)}</a></li>`)
      .join('');
    const file = node?.type === 'file' ? `<a href="${esc(node.assetUrl)}">Download ${esc(node.name)}</a>` : '';
    return `<noscript><h1>${esc(h1)}</h1><p>${esc(seoFor(node, path).description)}</p><ul>${links}</ul>${file}</noscript>`;
  };

  // real markup inside #root, identical in content to AboutPage.jsx
  const aboutHtml = (d) => {
    const a = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
    const faq = d.faq.map(([q, t]) => `<section><h2>${esc(q)}</h2><p>${esc(t)}</p></section>`).join('');
    const streams = d.streams
      .map((s) => `<section><h2>${a(s.href, `${s.name} notes`)}</h2>${s.groups
        .map((g) => `<h3>${a(g.href, g.title)}</h3><ul>${g.links.map((l) => `<li>${a(l.href, l.text)}</li>`).join('')}</ul>`)
        .join('')}</section>`)
      .join('');
    return `<article class="about-page"><h1>${esc(d.heading)}</h1><p>${esc(d.intro)}</p>${faq}<p>${a('/contact', 'Contact')}</p>${streams}</article>`;
  };

  return {
    name: 'lu-bca-seo',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        const template = String(index.source).replace(/<title>.*?<\/title>/, '');
        const render = (node, path) =>
          template
            .replace('</head>', () => `${head(node, path)}\n</head>`)
            .replace('<div id="root"></div>', () => `<div id="root"></div>${body(node, path)}`);
        const manifest = scan(root).map((e) => ({ path: e.relPath, ext: e.ext, url: e.url }));
        const lib = buildLibrary(manifest, null);
        const pages = [...lib.folderRouteMap.values(), ...lib.files].filter((n) => n.parent);

        index.source = render(lib.root, '/');
        for (const node of pages) {
          this.emitFile({ type: 'asset', fileName: `${node.route.slice(1)}/index.html`, source: render(node, node.route) });
        }
        this.emitFile({ type: 'asset', fileName: 'contact/index.html', source: render(null, '/contact') });

        const about = template
          .replace('</head>', () => `${head(null, '/about')}\n</head>`)
          .replace('<div id="root"></div>', () => `<div id="root">${aboutHtml(aboutData(lib.root))}</div>`);
        this.emitFile({ type: 'asset', fileName: 'about/index.html', source: about });

        let robots = ROBOTS;
        if (site) {
          const urls = ['/', '/about', '/contact', ...pages.map((n) => n.route)];
          this.emitFile({
            type: 'asset',
            fileName: 'sitemap.xml',
            source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(site + u)}</loc></url>`).join('\n')}\n</urlset>\n`,
          });
          robots += `\nSitemap: ${site}/sitemap.xml\n`;
        } else {
          this.warn('SITE_URL not set: skipping canonical, sitemap and JSON-LD');
        }
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots });
      },
    },
  };
}
