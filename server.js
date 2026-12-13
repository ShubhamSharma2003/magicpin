// Zero-dependency server for the godrejbuilder.co.in clone.
// Serves the built SPA from ./public and a read-only snapshot of the
// site's backend API from ./data (mounted at /api).
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const LEADS_FILE = process.env.LEADS_FILE || path.join(__dirname, 'leads.jsonl');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.gif': 'image/gif', '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
};

const load = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const PROJECTS = load('projects.json').data;
const BLOGS = load('blogs.json').data;

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(data);
}

function paginate(items, q, defLimit) {
  const limit = Math.max(1, parseInt(q.get('limit'), 10) || defLimit);
  const page = Math.max(1, parseInt(q.get('page'), 10) || 1);
  const data = items.slice((page - 1) * limit, page * limit);
  return { success: true, count: data.length, totalPages: Math.max(1, Math.ceil(items.length / limit)),
    currentPage: page, total: items.length, data };
}

const lc = (v) => String(v == null ? '' : v).toLowerCase();
const refMatches = (ref, v) => ref && [ref._id, ref.slug, ref.name].some((x) => lc(x) === lc(v));

function filterProjects(q) {
  let list = PROJECTS.filter((p) => p.status === 'published' || !p.status);
  const city = q.get('city'), loc = q.get('location'), dev = q.get('developer'),
    st = q.get('status'), pt = q.get('propertyType'), conf = q.get('configuration'),
    min = q.get('minPrice'), max = q.get('maxPrice'), search = q.get('search'),
    feat = q.get('isFeatured');
  if (city) list = list.filter((p) => refMatches(p.city, city) || lc(p.citySlug) === lc(city));
  if (loc) list = list.filter((p) => refMatches(p.location, loc) || lc(p.locSlug) === lc(loc));
  if (dev) list = list.filter((p) => refMatches(p.developer, dev));
  if (st) list = list.filter((p) => lc(p.projectStatus) === lc(st));
  if (pt) list = list.filter((p) => refMatches(p.propertyType, pt));
  if (conf) list = list.filter((p) => (p.configurations || []).some((c) => lc(c).trim() === lc(conf).trim()));
  if (min) list = list.filter((p) => (p.startingPrice || 0) >= Number(min));
  if (max) list = list.filter((p) => (p.startingPrice || 0) <= Number(max));
  if (feat === 'true') list = list.filter((p) => p.isFeatured)
    .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
  if (search) {
    const s = lc(search);
    list = list.filter((p) => [p.name, p.title, p.sector, p.shortDescription,
      p.location && p.location.name].some((x) => lc(x).includes(s)));
  }
  return list;
}

function filterBlogs(q) {
  let list = BLOGS.slice();
  const st = q.get('status'), cat = q.get('category'), search = q.get('search');
  if (st) list = list.filter((b) => lc(b.status) === lc(st));
  if (cat && lc(cat) !== 'all') list = list.filter((b) => lc(b.category) === lc(cat));
  if (search) list = list.filter((b) => [b.title, b.smallDescription].some((x) => lc(x).includes(lc(search))));
  return list;
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
  });
}

function fileJson(dir, slug) {
  if (!/^[a-z0-9-]+$/i.test(slug)) return null;
  const f = path.join(DATA, dir, slug + '.json');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
}

async function api(req, res, url) {
  const p = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const q = url.searchParams;
  let m;

  if (req.method === 'GET') {
    if (p === '/projects') return send(res, 200, paginate(filterProjects(q), q, 10));
    if ((m = p.match(/^\/projects\/slug\/([^/]+)$/))) {
      const body = fileJson('projects', m[1]);
      return body ? send(res, 200, body) : send(res, 404, { success: false, message: 'Project not found' });
    }
    if (p === '/blogs') return send(res, 200, paginate(filterBlogs(q), q, 10));
    if ((m = p.match(/^\/blogs\/slug\/([^/]+)$/))) {
      const body = fileJson('blogs', m[1]);
      return body ? send(res, 200, body) : send(res, 404, { success: false, message: 'Blog not found' });
    }
    if ((m = p.match(/^\/(meta|settings)\/([a-z_-]+)$/))) {
      const f = path.join(DATA, `${m[1]}-${m[2]}.json`);
      if (fs.existsSync(f)) return send(res, 200, fs.readFileSync(f, 'utf8'));
      return send(res, 200, { success: true, data: m[1] === 'meta' ? [] : null });
    }
    if (p === '/home-sections') return send(res, 200, fs.readFileSync(path.join(DATA, 'home-sections.json'), 'utf8'));
    if (p === '/leads/visitor-info') {
      const ua = req.headers['user-agent'] || '';
      return send(res, 200, { success: true, data: {
        ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(),
        device: /Mobi|Android|iPhone/i.test(ua) ? 'Mobile' : 'Desktop',
        os: 'Unknown OS', browser: 'Unknown Browser', suburb: '', city: '', state: '', country: '',
        postalCode: '', isp: '' } });
    }
    if (p === '/auth/me') return send(res, 401, { success: false, message: 'Not authorized' });
  }

  if (req.method === 'POST') {
    if (p === '/leads' || p === '/leads/track-whatsapp') {
      const body = await readBody(req);
      const entry = { type: p === '/leads' ? 'lead' : 'whatsapp', receivedAt: new Date().toISOString(), ...body };
      fs.appendFile(LEADS_FILE, JSON.stringify(entry) + '\n', () => {});
      return send(res, 201, { success: true, message: 'Thank you! Our team will contact you shortly.', data: entry });
    }
    if (p.startsWith('/auth/')) return send(res, 401, { success: false, message: 'Admin panel is not available in this static clone' });
  }

  return send(res, 404, { success: false, message: 'Not found' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  let file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', { 'Content-Type': 'text/plain' });
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // Missing asset files 404; everything else is a client-side route.
    if (/^\/(assets|uploads)\//.test(rel) || path.extname(rel)) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    file = path.join(PUBLIC, 'index.html');
  }
  const ext = path.extname(file).toLowerCase();
  const cache = /^\/(assets|uploads)\//.test(rel) ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
  fs.createReadStream(file).pipe(res);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return api(req, res, url).catch((e) => send(res, 500, { success: false, message: e.message }));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { success: false });
  serveStatic(req, res, url);
}).listen(PORT, () => console.log(`godrejbuilder clone running at http://localhost:${PORT}`));
