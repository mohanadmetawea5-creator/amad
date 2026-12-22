// Feedback from the site. POST saves one reply to a private store. GET shows the replies, but only on addresses
// that Vercel protects with the owner's sign-in; the public address never shows them.
import { put, list, get } from '@vercel/blob';
const ALLOWED = ['https://mohanadmetawea5-creator.github.io', 'https://amad-ten.vercel.app'];
const OWNER_HOSTS = ['amad-amad16.vercel.app', 'amad-git-main-amad16.vercel.app'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const hits = new Map();
function tooMany(ip) {
  const now = Date.now(), l = (hits.get(ip) || []).filter(t => now - t < 36e5);
  if (l.length >= 8) return true;
  l.push(now); hits.set(ip, l);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return false;
}
const page = rows => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>AMAD feedback</title><style>body{margin:0;background:#08162d;color:#fff;font:16px/1.65 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:28px 18px}h1{font-weight:500;margin:0 0 4px}p{margin:4px 0}.m{color:#c6d3e6;font-size:14px}article{border-top:1px solid #ffffff29;padding:16px 0;overflow-wrap:anywhere;white-space:pre-line}b{font-weight:500}</style><main><h1>AMAD feedback</h1><p class="m">${rows.length} ${rows.length === 1 ? 'reply' : 'replies'}${rows.some(r => r.rate) ? `, average ${(rows.filter(r => r.rate).reduce((a, r) => a + r.rate, 0) / rows.filter(r => r.rate).length).toFixed(1)} out of 5` : ''}. Newest first.</p>${rows.map(r => `<article><p><b>${r.rate ? `${esc(r.rate)} / 5` : 'No rating'}</b> <span class="m">${esc(new Date(r.at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }))}</span></p>${r.unclear ? `<p class="m">What was least clear</p><p dir="auto">${esc(r.unclear)}</p>` : ''}${r.want ? `<p class="m">What would bring them back</p><p dir="auto">${esc(r.want)}</p>` : ''}</article>`).join('') || '<article>No replies yet.</article>'}</main></html>`;

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!OWNER_HOSTS.includes(req.headers.host)) return res.status(404).json({ error: 'not found' });
    try {
      const all = []; let cursor;
      do { const r = await list({ prefix: 'feedback/', limit: 1000, cursor }); all.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor && all.length < 3000);
      const newest = all.sort((a, b) => b.pathname.localeCompare(a.pathname)).slice(0, 200);
      const rows = (await Promise.all(newest.map(async b => { try { const f = await get(b.pathname, { access: 'private' }); return JSON.parse(await new Response(f.stream).text()); } catch (e) { return null; } }))).filter(Boolean);
      res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(page(rows));
    } catch (e) { console.error('feedback list', e.name, e.message); return res.status(502).json({ error: 'store' }); }
  }
  const origin = req.headers.origin || '';
  if (!ALLOWED.includes(origin)) return res.status(403).json({ error: 'origin' });
  res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'POST'); res.setHeader('Access-Control-Allow-Headers', 'content-type'); return res.status(204).end(); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const t = x => (typeof x === 'string' ? x.trim().slice(0, 1000) : '');
  const r = { at: new Date().toISOString(), rate: [1, 2, 3, 4, 5].includes(b.rate) ? b.rate : 0, unclear: t(b.unclear), want: t(b.want), lang: b.lang === 'en' ? 'en' : 'ar' };
  if (!r.rate && !r.unclear && !r.want) return res.status(400).json({ error: 'empty' });
  if (tooMany(String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x')) return res.status(429).json({ error: 'limit' });
  try {
    await put(`feedback/${r.at.replace(/[:.]/g, '-')}.json`, JSON.stringify(r), { access: 'private', addRandomSuffix: true, contentType: 'application/json', ttlDays: 365 });
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('feedback save', e.name, e.message); return res.status(502).json({ error: 'store' }); }
}
