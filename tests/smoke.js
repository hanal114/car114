// 간단 점검: 서버를 띄우고 주요 주소가 응답하는지 확인
const { spawn } = require('child_process');
const os = require('os'), path = require('path');
const dir = require('fs').mkdtempSync(path.join(os.tmpdir(), 'c114-'));
const s = spawn('node', ['server.js'], { env: { ...process.env, PORT: '3911', DATA_DIR: dir, ADMIN_PASSWORD: 'test-password-1' }, cwd: path.join(__dirname, '..') });
const get = (p, o) => fetch('http://localhost:3911' + p, o).then(r => r.status);
setTimeout(async () => {
  const checks = [['/healthz', 200], ['/', 200], ['/manifest.webmanifest', 200], ['/api/col?path=ops/main/salesApps', 200]];
  let bad = 0;
  for (const [p, want] of checks) { const got = await get(p); if (got !== want) { bad++; console.log('FAIL', p, got); } }
  if (await get('/api/doc?path=site/popup', { method: 'PUT', body: '{}' }) !== 403) { bad++; console.log('FAIL site write not blocked'); }
  s.kill(); console.log(bad ? 'FAILED' : 'OK'); process.exit(bad ? 1 : 0);
}, 800);
