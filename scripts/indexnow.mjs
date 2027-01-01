// run after a deploy is live: SITE_URL=https://your.domain npm run indexnow
const KEY = '527cfa21f2afe08ca6e08b4eb7f12a16';
const site = (process.env.SITE_URL || process.argv[2] || 'https://lu-bca.vercel.app').replace(/\/$/, '');
if (!site) throw new Error('usage: npm run indexnow -- https://your.domain');

const xml = await (await fetch(`${site}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(site).host, key: KEY, keyLocation: `${site}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow: ${res.status}, ${urlList.length} URLs`);
