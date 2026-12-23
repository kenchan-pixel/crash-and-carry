// Plays whole races in real Chrome with real key events, in real time, and reports what a player would meet:
// frame rate, console errors, finishing place, and whether the next race starts from the receipt.
//   node tests/play-in-chrome.mjs <gameDir> <outDir> [circuitButtonText ...]
//   START="LAST BASKET"  starts with that title button instead; SHOTS=3,40,60  picks the seconds to photograph.
//   STYLES=express,cover  is how each race in turn is driven, e.g. two different TIME TRIAL runs of one department.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';

const [, , gameDir, outDir, ...wanted] = process.argv;
const departments = wanted.length ? wanted : ['FRESH HALL'];
mkdirSync(outDir, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const file = join(gameDir, req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0]);
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cc-play-'))}`,
  '--no-first-run', '--window-size=1280,800', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
  '--autoplay-policy=no-user-gesture-required', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((done) => {
  let text = '';
  chrome.stderr.on('data', (chunk) => {
    text += chunk;
    const match = text.match(/ws:\/\/\S+/);
    if (match) done(match[0]);
  });
});
const tabs = await (await fetch(`http://127.0.0.1:${wsUrl.match(/:(\d+)\//)[1]}/json`)).json();
const socket = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((done) => { socket.onopen = done; });
let nextId = 0;
const waiting = new Map();
const problems = [];
socket.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  else if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
};
const send = (method, params = {}) => new Promise((done) => {
  const id = ++nextId;
  waiting.set(id, done);
  socket.send(JSON.stringify({ id, method, params }));
});
const run = async (expression) => {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply.result.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description);
  return reply.result.result.value;
};
const shoot = async (name) => {
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  writeFileSync(join(outDir, `${name}.jpg`), Buffer.from(shot.result.data, 'base64'));
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
await sleep(4000);

// The "hands": reads the race like a player would see it and holds or releases real keys every frame.
const handsFor = (style) => `(async () => {
  const { createScriptedInputProvider } = await import('./src/shot-replays.js');
  const think = createScriptedInputProvider('${style}');
  const down = new Set();
  const key = (code, on) => {
    if (on === down.has(code)) return;
    on ? down.add(code) : down.delete(code);
    window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  };
  const stats = { frames: 0, slow: 0, worst: 0, started: performance.now() };
  let last = performance.now(); let lastUse = 0;
  window.__HANDS__ = stats;
  const loop = (now) => {
    const sim = window.__CRASH_CARRY_SIM__();
    const gap = now - last; last = now;
    if (sim.state.phase === 'racing') { stats.frames++; if (gap > 34) stats.slow++; stats.worst = Math.max(stats.worst, gap); stats.playMs = (stats.playMs ?? 0) + gap; if (stats.playMs > 20000) { stats.lateFrames = (stats.lateFrames ?? 0) + 1; stats.lateMs = (stats.lateMs ?? 0) + gap; } }
    if (sim.state.phase === 'finished') { for (const c of [...down]) key(c, false); stats.done = true; return; }
    const want = think(sim);
    key('KeyA', want.steer < -0.3); key('KeyD', want.steer > 0.3);
    if (sim.state.phase === 'grid' || (sim.state.player.push.mode !== 'seated' && want.hopTap)) {
      key('KeyW', want.pushTap); key('Space', want.hopTap);
    } else { key('KeyW', true); key('Space', want.drift); }
    if (sim.state.player.fizz >= 1 && !want.steer && now - lastUse > 900) { lastUse = now; key('KeyF', true); key('KeyF', false); }
    if (want.useItem && now - lastUse > 400) { lastUse = now; key('KeyE', true); key('KeyE', false); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})()`;
const clickButton = (text) => run(`(() => {
  const b = [...document.querySelectorAll('button,[role=button],a')].find((el) => el.offsetParent && el.textContent.toUpperCase().includes(${JSON.stringify(text)}));
  if (!b) return false; b.click(); return true; })()`);

// PROFILE=1 stops after 30 s and prints where the main thread spent its time.
function printHotFunctions({ nodes, samples, timeDeltas }) {
  const own = new Map();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  samples.forEach((id, i) => {
    const { functionName, url, lineNumber } = byId.get(id).callFrame;
    const name = `${functionName || '(anon)'} ${url.split('/').pop()}:${lineNumber + 1}`;
    own.set(name, (own.get(name) ?? 0) + timeDeltas[i] / 1000);
  });
  const total = [...own.values()].reduce((a, b) => a + b, 0);
  for (const [name, ms] of [...own].sort((a, b) => b[1] - a[1]).slice(0, 28)) console.log(`${((ms / total) * 100).toFixed(1).padStart(5)}%  ${name}`);
}

let failed = false;
for (const [index, department] of departments.entries()) {
  if (index > 0) { await send('Page.reload'); await sleep(4000); }
  // The START button names the chosen track too, so look only at the printed maps, one department after another.
  const picked = await run(`(() => {
    for (const tab of document.querySelectorAll('[data-department]')) {
      tab.click();
      const map = [...document.querySelectorAll('.map-card')].find((el) => el.textContent.toUpperCase().includes(${JSON.stringify(department)}));
      if (map) { map.click(); return true; }
    }
    return false; })()`);
  // On a first visit the race button says QUICK RACE and FIRST DAY is the big one
  if (!(await clickButton(process.env.START ?? 'START'))) await clickButton('QUICK RACE');
  await sleep(600);
  await run(handsFor((process.env.STYLES ?? '').split(',')[index] || 'finish'));
  const repeats = departments.slice(0, index).filter((name) => name === department).length;
  const slug = department.toLowerCase().replace(/\W+/g, '-') + (repeats ? `-again${repeats}` : '');
  for (let second = 0; second < 200; second++) {
    await sleep(1000);
    if (process.env.PROFILE && second === 20) { await send('Profiler.enable'); await send('Profiler.start'); }
    if (process.env.PROFILE && second === 30) { printHotFunctions((await send('Profiler.stop')).result.profile); break; }
    if ((process.env.SHOTS ?? '3,25,60').split(',').includes(String(second))) await shoot(`${slug}-${second}s`);
    if (await run('Boolean(window.__HANDS__.done)')) break;
  }
  await sleep(3500);
  await shoot(`${slug}-receipt`);
  const report = await run(`(() => { const s = window.__CRASH_CARRY_SIM__().state; const h = window.__HANDS__;
    return { phase: s.phase, circuit: s.circuit.id, place: s.player.finishOrder, raceSec: +(s.player.finishTime ?? 0).toFixed(1),
      outAfterLap: s.player.outAfterLap, due: s.player.finalTotalDue, fps: Math.round(h.frames / (h.playMs / 1000)), slowFrames: h.slow, worstMs: Math.round(h.worst), lateFps: Math.round(1000 / (h.lateMs / h.lateFrames)), canvas: document.getElementById('game-canvas').width }; })()`);
  console.log(department, picked ? '' : '(button not found)', JSON.stringify(report));
  if (report.phase !== 'finished') failed = true;
}
console.log(problems.length ? `CONSOLE PROBLEMS\n${problems.slice(0, 8).join('\n')}` : 'no console errors');
socket.close();
chrome.kill();
server.close();
process.exit(failed || problems.length ? 1 : 0);
