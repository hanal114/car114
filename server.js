// 반값차수리 CAR114 서버 — 외부 패키지 없이 Node.js만으로 동작
// - public/ 의 화면(index.html, 앱 아이콘, 영상)을 보여 줍니다.
// - 화면이 쓰던 저장 기능(claude.use('db'))을 이 서버의 /api 로 바꿔 연결합니다.
// - 관리자만 사이트 설정을 바꾸고 신청 목록(전화번호 등)을 볼 수 있습니다.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'car114.json');
const UP_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UP_DIR, { recursive: true });

// ── 저장소 (JSON 파일 하나) ──
let D = { docs: {}, cols: {}, secret: crypto.randomBytes(32).toString('hex'), adminPw: '' };
try { D = Object.assign(D, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) { /* 처음 실행 */ }
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
function flush() {
  clearTimeout(saveTimer);
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(D));
  fs.renameSync(tmp, DB_FILE);
}
// content/carinfo.json 의 '자동차 관련 정보' 글을 합칩니다 (저장소에 글을 올리면 배포 때 반영)
try {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'content', 'carinfo.json'), 'utf8')).items || [];
  const cur = (D.docs['site/carinfo'] && D.docs['site/carinfo'].items) || [];
  const have = new Set(cur.map(x => x.id)); const add = seed.filter(x => x && x.id && !have.has(x.id));
  if (add.length) D.docs['site/carinfo'] = Object.assign({}, D.docs['site/carinfo'], { items: [...add, ...cur].sort((a, b) => String(b.date).localeCompare(String(a.date))) });
} catch (e) { /* 글 파일이 없으면 넘어갑니다 */ }
flush();
// 매일 백업 1개 (최근 14개 보관)
function backup() {
  try {
    const dir = path.join(DATA_DIR, 'backup'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `car114-${new Date().toISOString().slice(0, 10)}.json`);
    if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(D));
    fs.readdirSync(dir).sort().slice(0, -14).forEach(x => fs.unlinkSync(path.join(dir, x)));
  } catch (e) { console.error('backup', e.message); }
}
backup(); setInterval(backup, 6 * 3600e3);

// ── 관리자 비밀번호 ──
function hashPw(pw) { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(pw, s, 32).toString('hex'); }
function checkPw(pw, h) {
  if (!h) return false; const [s, k] = h.split(':');
  const a = Buffer.from(k, 'hex'), b = crypto.scryptSync(pw, s, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function adminPwOk(pw) {
  if (D.adminPw) return checkPw(pw, D.adminPw);
  return !!process.env.ADMIN_PASSWORD && pw === process.env.ADMIN_PASSWORD;
}

// 서버 설정(ADMIN_PASSWORD_SET)에 값이 있으면 시작할 때 관리자 비밀번호를 그 값으로 바꿉니다
if (process.env.ADMIN_PASSWORD_SET && !(D.adminPw && checkPw(process.env.ADMIN_PASSWORD_SET, D.adminPw))) { D.adminPw = hashPw(process.env.ADMIN_PASSWORD_SET); flush(); console.log('관리자 비밀번호를 서버 설정값으로 바꿨습니다'); }

// ── 서명 쿠키 ──
const SECRET = process.env.SESSION_SECRET || D.secret;
const sign = v => v + '.' + crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function unsign(s) { if (!s) return null; const i = s.lastIndexOf('.'); if (i < 0) return null; const v = s.slice(0, i); const a = Buffer.from(sign(v)), b = Buffer.from(s); return a.length === b.length && crypto.timingSafeEqual(a, b) ? v : null; }
function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
const SECURE = process.env.NODE_ENV === 'production' ? '; Secure' : '';
function isAdmin(req) { const v = unsign(cookies(req).c114adm); if (!v) return false; const [who, exp] = v.split('|'); return who === 'admin' && Number(exp) > Date.now(); }
function setAdmin(res, on) {
  const val = on ? sign(`admin|${Date.now() + 7 * 86400e3}`) : '';
  res.setHeader('Set-Cookie', `c114adm=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${on ? 7 * 86400 : 0}${SECURE}`);
}


// ── 오픈 전 잠금: PREVIEW_PASSWORD 가 있으면 비밀번호를 아는 관계자만 볼 수 있습니다 ──
const PREVIEW_PW = process.env.PREVIEW_PASSWORD || '';
function previewOk(req) { if (!PREVIEW_PW) return true; if (isAdmin(req)) return true; const v = unsign(cookies(req).c114pv); return !!v && v.startsWith('pv|') && Number(v.split('|')[1]) > Date.now(); }
function previewPage(res, msg) {
  const OG_BASE = (process.env.SITE_URL || '').replace(/\/$/, '');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...SEC_HEADERS });
  res.end(`<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>셀프진단하고 반값차수리.CAR114</title><meta name="description" content="증상만 고르면 고장 부위를 알려드려요. 차 몰라도 괜찮아요, 반값으로 수리하세요."><meta property="og:type" content="website"><meta property="og:site_name" content="반값차수리 CAR114"><meta property="og:title" content="셀프진단하고 반값차수리.CAR114"><meta property="og:description" content="증상만 고르면 고장 부위를 알려드려요. 차 몰라도 괜찮아요, 반값으로 수리하세요."><meta property="og:image" content="${OG_BASE}/icons/icon-512.png"><meta property="og:image:width" content="512"><meta property="og:image:height" content="512"><meta property="og:url" content="${OG_BASE}/"><link rel="icon" href="/icons/favicon-32.png"><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;background:linear-gradient(160deg,#0f1a2e,#1b2a48);color:#fff;word-break:keep-all}
.card{width:100%;max-width:380px;text-align:center}.logo{width:76px;height:76px;border-radius:20px;margin:0 auto 18px;display:block;box-shadow:0 10px 30px #0006}
h1{font-size:26px;margin:0 0 8px}p{margin:0 0 26px;color:#c9d2e3;line-height:1.6;font-size:15.5px}
form{background:#fff;border-radius:18px;padding:20px;color:#13213a}label{display:block;text-align:left;font-weight:800;font-size:15px;margin-bottom:8px}
input{width:100%;font-size:24px;letter-spacing:10px;text-align:center;padding:12px;border:1.5px solid #cfd5df;border-radius:12px}
button{width:100%;margin-top:12px;min-height:52px;border:0;border-radius:12px;background:linear-gradient(135deg,#f3dfa6,#c9a45c);color:#1a1a1a;font-size:17px;font-weight:800;cursor:pointer}
.err{color:#b3261e;font-weight:700;font-size:14px;margin:10px 0 0;min-height:18px}</style></head><body><main class="card">
<img class="logo" src="/icons/icon-192.png" alt="CAR114">
<h1>서비스 준비중입니다</h1><p>반값차수리 CAR114가 곧 문을 엽니다.<br>조금만 기다려 주세요.</p>
<form method="post" action="/__preview"><label for="pw">관계자 비밀번호</label><input id="pw" name="pw" type="password" inputmode="numeric" autocomplete="off" required autofocus><button type="submit">들어가기</button><p class="err" role="alert">${msg || ''}</p></form>
</main></body></html>`);
}

// ── 로그인 시도 제한 (IP당 10분에 10번) ──
const tries = new Map();
function tooMany(ip) { const now = Date.now(); const t = (tries.get(ip) || []).filter(x => now - x < 600e3); tries.set(ip, t); return t.length >= 10; }
function addTry(ip) { (tries.get(ip) || tries.set(ip, []).get(ip)).push(Date.now()); }
// 쓰기 제한 (IP당 1분에 60번)
const writes = new Map();
function writeLimited(ip) { const now = Date.now(); const t = (writes.get(ip) || []).filter(x => now - x < 60e3); t.push(now); writes.set(ip, t); return t.length > 60; }
setInterval(() => { tries.clear(); writes.clear(); }, 3600e3);

// ── 권한 규칙 ──
// site/* : 누구나 읽기, 관리자만 쓰기 (사이트 문구·설정)
// ops/main/* : 손님이 신청서를 남길 수 있는 곳. 읽기는 관리자만 (전화번호 보호)
//   단, 아래 목록은 개인정보가 없어 누구나 읽을 수 있습니다.
const PUBLIC_READ = new Set(['ops/main/diagEv', 'ops/main/agVisits']);
const OK_COL = /^ops\/main\/[A-Za-z]{2,30}$/;
const OK_DOC = /^site\/[A-Za-z]{2,30}$/;
const OK_ID = /^[\w.-]{1,80}$/;

// ── 요청 본문 ──
function body(req, limit) {
  return new Promise((ok, no) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { no(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', no);
  });
}
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' };
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC_HEADERS }); res.end(JSON.stringify(obj)); }

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.pdf': 'application/pdf' };

function serveFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const head = { 'Content-Type': type, 'Cache-Control': cache, ...SEC_HEADERS };
    const range = req.headers.range;
    if (range && type === 'video/mp4') {
      const m = /bytes=(\d*)-(\d*)/.exec(range); let s = m && m[1] ? +m[1] : 0; let e = m && m[2] ? +m[2] : st.size - 1;
      if (s >= st.size || e >= st.size || s > e) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': e - s + 1 });
      return fs.createReadStream(file, { start: s, end: e }).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': st.size, ...(type === 'video/mp4' ? { 'Accept-Ranges': 'bytes' } : {}) });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}
function notFound(res) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('페이지를 찾을 수 없습니다.'); }

// index.html 에 연결 스크립트를 끼워 넣어 한 번만 만들어 둡니다.
let INDEX = null;
function indexHtml() {
  if (INDEX) return INDEX;
  let h = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  const bridge = fs.readFileSync(path.join(__dirname, 'lib', 'bridge.js'), 'utf8');
  const gate = fs.readFileSync(path.join(__dirname, 'lib', 'gate.js'), 'utf8');
  h = h.replace('<head>', '<head>\n<script>' + bridge + '</script>');
  h = h.replace(/<\/body>(?![\s\S]*<\/body>)/, '<script>' + gate + '</script>\n</body>');
  // 카카오톡·문자 링크 미리보기
  const BASE = (process.env.SITE_URL || 'https://car114.co.kr').replace(/\/$/, '');
  const T = '셀프진단하고 반값차수리 | CAR114';
  const DSC = '차 몰라도 괜찮아요. 증상만 고르면 고장 부위를 알려드려요. 1분 무료 셀프진단, 바가지 안 쓰는 수리비 견적.';
  // 예전 미리보기용으로 남아 있던 두 번째 메타 묶음(검색 차단 noindex 포함)을 지웁니다
  h = h.replace(/<meta content="[^"]*" (?:name="(?:robots|description|twitter:card)"|property="og:[a-z_]+")\/?>\s*/g, '');
  h = h.replace(/<title>[^<]*<\/title>/, `<title>${T}</title>`)
    .replace(/<meta property="og:title" content="[^"]*"\/?>/, `<meta property="og:title" content="${T}"/>`)
    .replace(/<meta property="og:description" content="[^"]*"\/?>/, `<meta property="og:description" content="${DSC}"/>`)
    .replace('<meta property="og:type" content="website"/>', `<meta property="og:type" content="website"/>
<meta property="og:site_name" content="반값차수리 CAR114"/>
<meta property="og:url" content="${BASE}/"/>
<meta property="og:image" content="${BASE}/og-image.jpg"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:image:alt" content="차 몰라도 괜찮아요. 반값으로 수리하세요! CAR114 반값차수리"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${BASE}/og-image.jpg"/>`);
  INDEX = Buffer.from(h);
  return INDEX;
}

const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  try {
    if (p === '/healthz') return json(res, 200, { ok: true });
    if (p === '/admin' || p === '/admin/') { res.writeHead(302, { Location: '/#admin' }); return res.end(); }

    // 오픈 전 잠금
    if (p === '/__preview' && req.method === 'POST') {
      if (tooMany(ip)) return previewPage(res, '여러 번 틀렸어요. 10분 뒤 다시 시도해 주세요.');
      const pw = new URLSearchParams((await body(req, 2048)).toString()).get('pw') || '';
      if (!PREVIEW_PW || pw !== PREVIEW_PW) { addTry(ip); return previewPage(res, '비밀번호가 맞지 않습니다.'); }
      res.writeHead(303, { 'Set-Cookie': `c114pv=${encodeURIComponent(sign('pv|' + (Date.now() + 30 * 86400e3)))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${SECURE}`, Location: '/' });
      return res.end();
    }
    if (!previewOk(req) && !/^\/(icons\/|favicon)/.test(p)) {
      if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /\n'); }
      if (p.startsWith('/api/')) return json(res, 403, { error: '서비스 준비중입니다.' });
      if (p === '/' || p === '/index.html') return previewPage(res, '');
      res.writeHead(302, { Location: '/' }); return res.end();
    }

    // ── 관리자 로그인 ──
    if (p === '/api/me') return json(res, 200, { admin: isAdmin(req), needSetup: !D.adminPw && !process.env.ADMIN_PASSWORD });
    if (p === '/api/login' && req.method === 'POST') {
      if (tooMany(ip)) return json(res, 429, { error: '잠시 후 다시 시도해 주세요.' });
      const b = JSON.parse((await body(req, 4096)).toString() || '{}');
      const pw = String(b.pw || '');
      if (!D.adminPw && !process.env.ADMIN_PASSWORD) {
        // 처음 한 번: 입력한 비밀번호를 관리자 비밀번호로 정합니다.
        if (pw.length < 8) return json(res, 400, { error: '비밀번호는 8자 이상으로 정해 주세요.' });
        D.adminPw = hashPw(pw); save();
      } else if (!adminPwOk(pw)) { addTry(ip); return json(res, 401, { error: '비밀번호가 맞지 않습니다.' }); }
      if (!D.adminPw) { D.adminPw = hashPw(pw); save(); }
      setAdmin(res, true); return json(res, 200, { ok: true });
    }
    if (p === '/api/logout' && req.method === 'POST') { setAdmin(res, false); return json(res, 200, { ok: true }); }
    if (p === '/api/password' && req.method === 'POST') {
      if (!isAdmin(req)) return json(res, 403, { error: '관리자만 바꿀 수 있습니다.' });
      const b = JSON.parse((await body(req, 4096)).toString() || '{}');
      if (!adminPwOk(String(b.old || ''))) return json(res, 401, { error: '지금 비밀번호가 맞지 않습니다.' });
      if (String(b.pw || '').length < 8) return json(res, 400, { error: '새 비밀번호는 8자 이상으로 정해 주세요.' });
      D.adminPw = hashPw(String(b.pw)); save(); return json(res, 200, { ok: true });
    }
    if (p === '/api/backup') {
      if (!isAdmin(req)) return json(res, 403, { error: 'forbidden' });
      flush();
      const { adminPw, secret, ...data } = D;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="car114-backup-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(data, null, 1));
    }

    // ── 사이트 설정 문서 (site/*) ──
    if (p === '/api/doc') {
      const dp = u.searchParams.get('path') || '';
      if (!OK_DOC.test(dp)) return json(res, 400, { error: 'bad path' });
      if (req.method === 'GET') return json(res, 200, { data: D.docs[dp] ?? null });
      if (!isAdmin(req)) return json(res, 403, { error: '관리자만 저장할 수 있습니다.' });
      if (req.method === 'PUT') { D.docs[dp] = JSON.parse((await body(req, 20 * 1024 * 1024)).toString()); save(); return json(res, 200, { ok: true }); }
      if (req.method === 'DELETE') { delete D.docs[dp]; save(); return json(res, 200, { ok: true }); }
    }

    // ── 신청·기록 모음 (ops/main/*) ──
    if (p === '/api/col') {
      const cp = u.searchParams.get('path') || '';
      if (!OK_COL.test(cp)) return json(res, 400, { error: 'bad path' });
      const admin = isAdmin(req);
      const col = D.cols[cp] || {};
      if (req.method === 'GET') {
        if (!admin && !PUBLIC_READ.has(cp)) return json(res, 200, { docs: [], hidden: true });
        return json(res, 200, { docs: Object.entries(col).map(([id, data]) => ({ id, data })) });
      }
      const id = u.searchParams.get('id') || '';
      if (!OK_ID.test(id)) return json(res, 400, { error: 'bad id' });
      if (req.method === 'PUT') {
        if (!admin && writeLimited(ip)) return json(res, 429, { error: '잠시 후 다시 시도해 주세요.' });
        const data = JSON.parse((await body(req, (admin ? 20 : 2) * 1024 * 1024)).toString());
        (D.cols[cp] = D.cols[cp] || {})[id] = data; save();
        return json(res, 200, { ok: true });
      }
      if (req.method === 'DELETE') {
        if (!admin) return json(res, 403, { error: '관리자만 지울 수 있습니다.' });
        if (D.cols[cp]) delete D.cols[cp][id]; save(); return json(res, 200, { ok: true });
      }
    }

    // ── 사진·파일 올리기 ──
    if (p === '/api/upload' && req.method === 'POST') {
      const admin = isAdmin(req);
      if (!admin && writeLimited(ip)) return json(res, 429, { error: '잠시 후 다시 시도해 주세요.' });
      const buf = await body(req, 10 * 1024 * 1024);
      const t = String(req.headers['content-type'] || '').split(';')[0];
      const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'application/pdf': '.pdf' }[t];
      if (!ext) return json(res, 400, { error: '사진 또는 PDF만 올릴 수 있습니다.' });
      const name = crypto.randomBytes(12).toString('hex') + ext;
      fs.writeFileSync(path.join(UP_DIR, name), buf);
      return json(res, 200, { id: name, url: '/uploads/' + name });
    }
    if (p.startsWith('/uploads/')) {
      const f = path.basename(p);
      if (!/^[a-f0-9]{24}\.(png|jpg|webp|gif|pdf)$/.test(f)) return notFound(res);
      return serveFile(req, res, path.join(UP_DIR, f), 'public, max-age=31536000, immutable');
    }

    // ── 검색 노출 ──
    const base = SITE_URL || `https://${req.headers.host}`;
    if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`); }
    if (p === '/sitemap.xml') { res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' }); return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc><changefreq>daily</changefreq></url></urlset>\n`); }

    // ── 화면 ──
    if (p === '/' || p === '/index.html') {
      const h = indexHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SEC_HEADERS });
      return res.end(req.method === 'HEAD' ? undefined : h);
    }
    if (p === '/sw.js') return serveFile(req, res, path.join(PUBLIC, 'sw.js'), 'no-cache');
    const f = path.join(PUBLIC, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
    if (!f.startsWith(PUBLIC + path.sep)) return notFound(res);
    return serveFile(req, res, f, /\.(mp4|jpg|png)$/.test(f) ? 'public, max-age=604800' : 'public, max-age=3600');
  } catch (e) {
    console.error(req.method, p, e.message);
    if (!res.headersSent) json(res, e.message === 'too large' ? 413 : 400, { error: e.message === 'too large' ? '파일이 너무 큽니다.' : '요청을 처리하지 못했습니다.' });
  }
});

process.on('SIGTERM', () => { try { flush(); } catch (e) {} process.exit(0); });
server.listen(PORT, () => console.log(`CAR114 서버 시작: 포트 ${PORT}, 데이터 ${DATA_DIR}`));
