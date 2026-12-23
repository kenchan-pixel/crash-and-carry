// Renders the sound of a whole seeded race without speakers, through the same code the game plays, and
// measures it: loudness (ITU-R BS.1770 / LUFS), true peaks, clicks, brightness and left/right balance.
//   node tests/measure-sound.mjs <outDir> [seconds=100] [seed=571] [driver=finish]
// Writes race.wav to outDir and prints one row per fader setting.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { tmpdir } from 'node:os';

const [, , outDir, seconds = '100', seed = '571', driver = 'finish'] = process.argv;
mkdirSync(outDir, { recursive: true });
const gameDir = new URL('../game', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
let finished;
const done = new Promise((resolve) => { finished = resolve; });
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      res.end();
      if (path === '/report') finished(JSON.parse(Buffer.concat(chunks)));
      else writeFileSync(join(outDir, 'race.wav'), Buffer.concat(chunks));
    });
    return;
  }
  const file = path === '/' ? null : join(gameDir, path);
  if (file && !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': file ? TYPES[extname(file)] ?? 'application/octet-stream' : 'text/html' });
  res.end(file ? readFileSync(file) : `<script type="module">(${measureInBrowser})(${JSON.stringify({ seconds: Number(seconds), seed: Number(seed), driver })})</script>`);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));

async function measureInBrowser({ seconds, seed, driver }) {
  const RATE = 44100;
  const send = (path, body) => fetch(path, { method: 'POST', body });
  try {
    const { createRaceSound } = await import('/src/sound/race-sound.js');
    const { createRaceAnnouncer } = await import('/src/race-announcer.js');
    const { createRaceSimulation } = await import('/src/race-rules.js');
    const { createCircuit } = await import('/src/circuits/index.js');
    const { createScriptedInputProvider } = await import('/src/shot-replays.js');

    async function renderRace(volumes) {
      const ctx = new OfflineAudioContext(2, RATE * seconds, RATE);
      const sound = createRaceSound(ctx);
      sound.open();
      let musicLap = 0;
      const audio = { ...sound, startMusic: (lap) => { musicLap = lap; } };
      const nothing = { showToast() {}, crossLine() {} };
      const announce = createRaceAnnouncer({ audio, hud: nothing, lapClock: nothing, learned: {}, stampAlbum() {}, honk: () => sound.playHorn(true) });
      const sim = createRaceSimulation(createCircuit('fresh-hall', {}), { seed });
      const pressKeys = createScriptedInputProvider(driver);
      const heard = {};
      sim.startRace();
      const FRAME = 1 / 60;
      const frame = () => {
        const events = sim.step(pressKeys(sim), FRAME);
        for (const { type } of events) heard[type] = (heard[type] ?? 0) + 1;
        announce(events, sim);
        if (events.some(({ type }) => type === 'race-complete')) {
          musicLap = 0;
          sound.playFinishFanfare();
        }
        sound.follow({ volumes, musicLap, state: sim.state, events });
      };
      for (let at = 1; at * FRAME < seconds; at++) ctx.suspend(at * FRAME).then(() => { frame(); ctx.resume(); });
      return { buffer: await ctx.startRendering(), heard };
    }

    // K-weighting: a high shelf, then a high pass, as the loudness standard asks
    async function kWeighted(buffer) {
      const ctx = new OfflineAudioContext(2, buffer.length, RATE);
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1500, gain: 4 }))
        .connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 38, Q: -6 })).connect(ctx.destination);
      source.start();
      return ctx.startRendering();
    }

    const db = (power) => (power > 1e-12 ? Number((10 * Math.log10(power)).toFixed(1)) : -120);
    function powerOf(samples, from, to) {
      let sum = 0;
      for (let i = from; i < to; i++) sum += samples[i] * samples[i];
      return sum / (to - from);
    }

    async function loudness(buffer) {
      const weighted = await kWeighted(buffer);
      const [left, right] = [weighted.getChannelData(0), weighted.getChannelData(1)];
      const size = Math.floor(RATE * 0.4);
      const blocks = [];
      for (let at = 0; at + size <= left.length; at += size / 4) blocks.push(powerOf(left, at, at + size) + powerOf(right, at, at + size));
      const lufs = (powers) => db(powers.reduce((a, b) => a + b, 0) / Math.max(1, powers.length)) - 0.7;
      const audible = blocks.filter((p) => db(p) - 0.7 > -70);
      const gated = audible.filter((p) => db(p) - 0.7 > lufs(audible) - 10);
      const loudestThree = Math.max(...blocks.map((_, i) => blocks.slice(i, i + 27).reduce((a, b) => a + b, 0) / 27));
      return { LUFS: lufs(gated).toFixed(1), 'loudest 3s': (db(loudestThree) - 0.7).toFixed(1) };
    }

    async function truePeak(buffer) {
      const ctx = new OfflineAudioContext(2, buffer.length * 4, RATE * 4);
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(ctx.destination);
      source.start();
      const fine = await ctx.startRendering();
      let peak = 0;
      for (const channel of [0, 1]) for (const v of fine.getChannelData(channel)) peak = Math.max(peak, Math.abs(v));
      return peak;
    }

    // A click is a jump far bigger than anything within the two milliseconds around it
    function countClicks(samples) {
      let clicks = 0;
      const near = 88;
      for (let i = near; i < samples.length - near; i += 1) {
        const jump = Math.abs(samples[i] - samples[i - 1]);
        if (jump < 0.12) continue;
        let around = 0;
        for (let k = 2; k < near; k++) around = Math.max(around, Math.abs(samples[i - k] - samples[i - k - 1]), Math.abs(samples[i + k] - samples[i + k - 1]));
        if (jump > around * 3) clicks += 1;
      }
      return clicks;
    }

    async function shareAbove(buffer, frequency) {
      const ctx = new OfflineAudioContext(1, buffer.length, RATE);
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency })).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency })).connect(ctx.destination);
      source.start();
      const high = (await ctx.startRendering()).getChannelData(0);
      const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
      return powerOf(high, 0, high.length) / Math.max(1e-12, (powerOf(left, 0, left.length) + powerOf(right, 0, right.length)) / 2);
    }

    function wavOf(buffer) {
      const view = new DataView(new ArrayBuffer(44 + buffer.length * 4));
      [0x52494646, 36 + buffer.length * 4, 0x57415645, 0x666d7420, 16].forEach((v, i) => view.setUint32(i * 4, v, i === 1 || i === 4));
      view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, RATE, true); view.setUint32(28, RATE * 4, true);
      view.setUint16(32, 4, true); view.setUint16(34, 16, true); view.setUint32(36, 0x64617461); view.setUint32(40, buffer.length * 4, true);
      const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
      for (let i = 0; i < buffer.length; i++) {
        view.setInt16(44 + i * 4, left[i] * 32767, true);
        view.setInt16(46 + i * 4, right[i] * 32767, true);
      }
      return view.buffer;
    }

    const FADERS = {
      'as shipped': { music: 0.55, sfx: 0.8, announce: 0.85 },
      'music only': { music: 0.55, sfx: 0, announce: 0 },
      'effects only': { music: 0, sfx: 0.8, announce: 0 },
      'tannoy only': { music: 0, sfx: 0, announce: 0.85 },
      'all at full': { music: 1, sfx: 1, announce: 1 },
      'all at zero': { music: 0, sfx: 0, announce: 0 },
    };
    const rows = [];
    let events = {};
    for (const [name, volumes] of Object.entries(FADERS)) {
      const { buffer, heard } = await renderRace(volumes);
      const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
      const sides = [];
      for (let at = 0; at + RATE / 4 <= left.length; at += RATE / 4) {
        const [l, r] = [powerOf(left, at, at + RATE / 4), powerOf(right, at, at + RATE / 4)];
        if (l + r > 1e-6) sides.push(db(r) - db(l));
      }
      rows.push({
        faders: name,
        'true peak dBFS': db((await truePeak(buffer)) ** 2),
        ...(await loudness(buffer)),
        clicks: countClicks(left) + countClicks(right),
        'above 5 kHz': `${((await shareAbove(buffer, 5000)) * 100).toFixed(1)}%`,
        'widest left/right dB': sides.length ? `${Math.min(...sides).toFixed(1)} / ${Math.max(...sides).toFixed(1)}` : '-',
      });
      if (name === 'as shipped') {
        events = heard;
        await send('/race.wav', wavOf(buffer));
      }
    }
    await send('/report', JSON.stringify({ rows, events }));
  } catch (error) {
    await send('/report', JSON.stringify({ error: error.stack }));
  }
}

const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cc-sound-'))}`, '--no-first-run', '--remote-debugging-port=0',
  `http://127.0.0.1:${server.address().port}/`,
], { stdio: 'ignore' });
const report = await done;
chrome.kill();
server.close();
if (report.error) console.error(report.error);
else {
  console.table(report.rows);
  console.log('events in this race:', JSON.stringify(report.events));
}
process.exit(report.error ? 1 : 0);
