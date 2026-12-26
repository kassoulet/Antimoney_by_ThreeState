// Browser test, headless snap Firefox over WebDriver BiDi (no Chrome on this machine; replaces the CDP tools/uitest.mjs). Exit code 1 on failure.
// node tools/fftest.mjs [screenshot-dir]
// Serves web/ itself. Checks: the linked pages load (no broken local links/images); the player gets ready; the synthesised song in the page is
// the same as node's (hash of all s16 samples, row table); the canvas is 512x384 shown at 4:3; the size selector: 512x384, the 1024x512 box
// (the picture inside keeps 4:3, black bars at the sides) and fullscreen enter/exit; play advances the clock, pause holds it and the
// picture; seek; pictures per second in every scene, and the pictures seen while playing = those after a jump; the canvas text masks are built and change the picture where the script uses them (slots 3, 14, 16, 23); no console errors.
import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http'; import { fileURLToPath } from 'url';
import { setExeData } from '../web/fx/exedata.js'; import { renderSong, songHash } from '../web/audio/music.js'; import { Rand } from '../web/fx/rand.js';
const SCENES = [['slots 3+16', 5], ['slot 14', 18], ['slots 5+22', 30], ['slot 4', 44], ['slot 12', 58], ['slot 12 late', 71], ['slots 11+13', 80], ['slot 3', 95], ['slots 17+22+23', 108], ['slots 3+22+23', 120], ['slots 10+23', 134], ['slot 15', 146], ['slot 18', 158], ['slot 18 late', 172]];
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web'), shots = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream' };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
await new Promise(ok => srv.on('listening', ok));
const base = process.env.BASE || `http://127.0.0.1:${srv.address().port}/`;   // BASE=https://.../ tests the published site
// node's reference for the song
{ const b = fs.readFileSync(path.join(root, 'assets/exedata.bin')); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const S = renderSong(new Rand(1).rand, 179.5), nodeHash = songHash(S.left, S.right);

const port = 9900 + Math.floor(Math.random() * 90), snapDir = path.join(os.homedir(), 'snap/firefox/common');   // snap Firefox cannot see the host /tmp
const prof = fs.mkdtempSync(path.join(fs.existsSync(snapDir) ? snapDir : os.tmpdir(), 'ffprof-'));
// no sound card on the test machine: the cubeb mock context lets the AudioContext clock run. Headless Firefox never focuses its window, so its
// Fullscreen API always refuses the request and the player's viewport fill is what the fullscreen checks see.
fs.writeFileSync(path.join(prof, 'user.js'), 'user_pref("media.autoplay.default", 0);\nuser_pref("media.volume_scale", "0.0");\nuser_pref("media.autoplay.blocking_policy", 0);\nuser_pref("browser.shell.checkDefaultBrowser", false);\nuser_pref("full-screen-api.allow-trusted-requests-only", false);\nuser_pref("full-screen-api.transition-duration.enter", "0 0");\nuser_pref("full-screen-api.transition-duration.leave", "0 0");\nuser_pref("focusmanager.testmode", true);\nuser_pref("media.cubeb.force_mock_context", true);\n');
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, `--remote-debugging-port=${port}`, '--width=1100', '--height=900'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const quit = code => { try { ws?.close(); } catch {} ff.kill(); srv.close(); fs.rmSync(prof, { recursive: true, force: true }); process.exit(code); };
let ws; for (let i = 0; i < 100 && !ws; i++) { await sleep(300); try { const w = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((ok, ko) => { w.onopen = ok; w.onerror = ko; }); ws = w; } catch {} }
if (!ws) { console.log('could not connect to firefox'); quit(1); }
let id = 0; const pend = new Map(), logs = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'log.entryAdded') logs.push(d.params.level + ': ' + d.params.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });
const ctx = (await send('browsingContext.getTree', {})).result.contexts[0].context;
const ev = async e => { const r = await send('script.evaluate', { expression: e, target: { context: ctx }, awaitPromise: true, resultOwnership: 'none' }); if (r.error || r.result?.type === 'exception') throw new Error(r.message || JSON.stringify(r.result?.exceptionDetails).slice(0, 300)); const v = r.result.result; return v.type === 'undefined' || v.type === 'null' ? null : v.value; };
const nav = async u => send('browsingContext.navigate', { context: ctx, url: u, wait: 'complete' });
let fails = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
const shot = async n => { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); const r = await send('browsingContext.captureScreenshot', { context: ctx }); if (r.result) fs.writeFileSync(path.join(shots, n + '.png'), Buffer.from(r.result.data, 'base64')); };
try {
  // 1. the other pages
  for (const p of ['about.html', 'porting.html', 'writeups/WRITEUP-effects.html', 'writeups/WRITEUP-asm.html']) {
    await nav(base + p); const o = JSON.parse(await ev("JSON.stringify({t:document.title,imgs:[...document.images].length,broken:[...document.images].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src),links:[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>!/^(https?:|#|\\?|mailto:)/.test(h))})"));
    const bad = []; for (const h of o.links) { const u = new URL(h, base + p).href.replace(/#.*/, ''); const s = await fetch(u).then(x => x.status).catch(() => 0); if (s !== 200) bad.push(h + ':' + s); }
    check(o.broken.length === 0 && bad.length === 0, `${p}: "${o.t}", ${o.imgs} images, ${o.links.length} local links` + (o.broken.length ? ' broken images ' + o.broken.join(' ') : '') + (bad.length ? ' broken links ' + bad.join(' ') : ''));
  }
  // 2. the player
  await nav(base + 'index.html'); const tLoad = Date.now();
  for (let i = 0; i < 240 && !(await ev('window.demoReady === true')); i++) await sleep(250);
  check(await ev('window.demoReady === true'), `player ready (${((Date.now() - tLoad) / 1000).toFixed(1)} s after load, song synthesised in the page)`);
  const info = JSON.parse(await ev('JSON.stringify(window.songInfo)'));
  check(info.hash === nodeHash && info.frames === S.left.length && info.lead === S.lead, `song in the page = node's: hash ${info.hash.toString(16)} vs ${nodeHash.toString(16)}, ${info.frames} frames, lead-in ${info.lead}`);
  check(info.rows.length === S.rows.length && info.rows.every((v, i) => v === S.rows[i]), `row table in the page = node's (${info.rows.length} rows)`);
  const box = await ev('(()=>{const r=document.getElementById("cv").getBoundingClientRect();return r.width/r.height})()');
  check(Math.abs(box - 4 / 3) < 0.01, 'canvas displayed 4:3: ' + box.toFixed(3));
  check(await ev('document.getElementById("cv").width === 512 && document.getElementById("cv").height === 384'), 'canvas buffer 512x384');
  // size selector: 512x384, the 1024x512 box (the 4:3 picture inside it), fullscreen enter and exit
  const rect = async s => JSON.parse(await ev(`(()=>{const r=document.querySelector("${s}").getBoundingClientRect();return JSON.stringify([r.width,r.height,r.width/r.height])})()`));
  const pick = async v => { await ev(`(()=>{const e=document.getElementById("size");e.value="${v}";e.dispatchEvent(new Event("change"));})()`); await sleep(400); };
  const sel = () => ev('document.getElementById("size").value');
  const four3 = r => Math.abs(r[2] - 4 / 3) < 0.01;
  const pad = await ev('document.documentElement.clientWidth');   // body padding 16 px a side
  await pick('native');
  let cv = await rect('#cv'), st = await rect('#stage');
  check(four3(cv) && cv[0] <= 640.5 && Math.abs(st[0] - cv[0]) < 1, `512x384 mode: canvas ${cv[0].toFixed(0)}x${cv[1].toFixed(0)} shown 4:3 (${cv[2].toFixed(3)}), box ${st[0].toFixed(0)}x${st[1].toFixed(0)}`);
  await pick('wide');
  cv = await rect('#cv'); st = await rect('#stage');
  const expW = Math.min(1024, pad - 32);
  check(Math.abs(st[0] - expW) < 2 && Math.abs(st[1] - expW / 2) < 2 && Math.abs(st[2] - 2) < 0.01, `1024x512 mode: box ${st[0].toFixed(0)}x${st[1].toFixed(0)} (2:1), expected ${expW.toFixed(0)}x${(expW / 2).toFixed(0)}`);
  check(four3(cv) && Math.abs(cv[1] - st[1]) < 2 && cv[0] < st[0] - 4, `1024x512 mode: picture ${cv[0].toFixed(0)}x${cv[1].toFixed(0)} keeps 4:3 (${cv[2].toFixed(3)}), fills the height, black bars at the sides`);
  // narrow window: the 1024x512 box is already as wide as the page, the picture must shrink inside it, not get cropped
  await send('browsingContext.setViewport', { context: ctx, viewport: { width: 500, height: 800 } }); await sleep(500);
  cv = await rect('#cv'); st = await rect('#stage');
  check(Math.abs(st[2] - 2) < 0.02 && four3(cv) && cv[0] <= st[0] + 1 && cv[1] <= st[1] + 1, `1024x512 mode in a 500 px window: box ${st[0].toFixed(0)}x${st[1].toFixed(0)}, picture ${cv[0].toFixed(0)}x${cv[1].toFixed(0)} fits inside at 4:3`);
  await send('browsingContext.setViewport', { context: ctx, viewport: null }); await sleep(500);
  // headless Firefox never focuses its window, so its Fullscreen API refuses the request; the page then fills the viewport instead
  await pick('full'); await sleep(500);
  const fs = JSON.parse(await ev(`JSON.stringify({el:document.fullscreenElement&&document.fullscreenElement.id,sel:document.getElementById("size").value,fill:document.getElementById("player").classList.contains("fill"),vw:innerWidth,vh:innerHeight,pr:(()=>{const r=document.getElementById("player").getBoundingClientRect();return [r.width,r.height]})()})`));
  cv = await rect('#cv');
  check(fs.sel === 'full' && (fs.el === 'player' || fs.fill), `fullscreen enters (${fs.el === 'player' ? 'the Fullscreen API' : 'the viewport fill fallback'}), selector shows "${fs.sel}"`);
  check(Math.abs(fs.pr[0] - fs.vw) < 2 && Math.abs(fs.pr[1] - fs.vh) < 2 && four3(cv) && cv[0] <= fs.vw + 1 && cv[1] <= fs.vh + 1, `fullscreen: player covers ${fs.pr[0].toFixed(0)}x${fs.pr[1].toFixed(0)} of ${fs.vw}x${fs.vh}, picture ${cv[0].toFixed(0)}x${cv[1].toFixed(0)} keeps 4:3 (${cv[2].toFixed(3)})`);
  await pick('wide'); await sleep(500);
  const ex = JSON.parse(await ev('JSON.stringify({el:!!document.fullscreenElement,fill:document.getElementById("player").classList.contains("fill"),sel:document.getElementById("size").value,wide:document.getElementById("player").classList.contains("wide")})'));
  st = await rect('#stage');
  check(!ex.el && !ex.fill && ex.sel === 'wide' && ex.wide && Math.abs(st[2] - 2) < 0.01, `fullscreen exit: back to the 1024x512 box (selector "${ex.sel}", box ${st[0].toFixed(0)}x${st[1].toFixed(0)})`);
  await pick('native');
  const cur = () => ev('window.clock.currentTime');
  const frame = () => ev('(()=>{const c=document.getElementById("cv"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<d.length;i+=4)h=Math.imul(h^d[i],16777619);return h>>>0;})()');
  const seek = async s => { await ev(`(()=>{const e=document.getElementById("seek");e.value=${s * 10};e.dispatchEvent(new Event("input"));})()`); await sleep(400); };
  await ev('document.getElementById("pp").click()'); await sleep(2000); const c1 = await cur();
  check(c1 > 1 && c1 < 3.5, `play advances the clock: ${c1.toFixed(2)} s after 2 s (the clock is the AudioContext time, so the context runs)`);
  await ev('document.getElementById("pp").click()'); await sleep(300); const p0 = await cur(), f0 = await frame(); await sleep(1200);
  check(await cur() === p0 && await frame() === f0, `pause holds the clock (${p0.toFixed(3)}) and the picture`);
  // text masks: render with the real masks, then with empty ones, count changed pixels (same module instance as player.js)
  const R = S.rows, msOf = ax => R[(ax >> 8) * 64 + (ax & 63)] + 840;
  const diff = (ax, blank) => ev(`(async()=>{const m=await import('./fx/compose.js');const a=new Uint8Array(512*384),b=new Uint8Array(512*384);m.render(${ax},${msOf(ax)},a);${blank};m.render(${ax},${msOf(ax)},b);let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n;})()`);
  for (const [o, r, n] of [[14, 20, 'slot3a'], [18, 20, 'slot3b'], [2, 40, 'slot14'], [0, 20, 'slot16'], [16, 20, 'slot23'], [8, 20, 'slot12'], [22, 20, 'slot15']]) { await seek(R[o * 64 + r] / 1000 + 0.5); await sleep(300); await shot(n); }
  check((await diff(0x228, 'm.setOverlay14(new Uint8Array(512*384))')) > 500, 'slot 14 overlay (order 2 row 40) changes the picture');
  check((await diff(0x214, 'm.setOverlay14(new Uint8Array(512*384))')) === 0, 'slot 14 overlay off before row 32');
  check((await diff(0x014, 'm.setMask16(new Uint8Array(4096))')) > 200, 'slot 16 "anti" mask changes the picture (order 0)');
  check((await diff(0x1014, 'm.setStrips23([0,1,2,3,4].map(()=>new Uint8Array(0x6000)))')) > 500, 'slot 23 text strips change the picture (order 16)');
  const d3 = JSON.parse(await ev(`(async()=>{const m=await import('./fx/compose.js');const A=[0xe14,0x1214].map(ax=>{const a=new Uint8Array(512*384);m.render(ax,[${msOf(0xe14)},${msOf(0x1214)}][ax===0xe14?0:1],a);return [ax,a];});
    m.setText3([0,1].map(()=>new Uint8Array(3584*200)));const out=[];for(const [ax,a] of A){const b=new Uint8Array(512*384);m.render(ax,[${msOf(0xe14)},${msOf(0x1214)}][ax===0xe14?0:1],b);let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;out.push(n);}return JSON.stringify(out);})()`));
  check(d3[0] > 500 && d3[1] > 500, `slot 3 overlay changes the picture: order 14 (opening line) ${d3[0]} px, order 18 ("work consume sleep") ${d3[1]} px`);
  await seek(100); check(Math.abs(await cur() - 100) < 0.05, `seek to 100 s (paused): clock ${(await cur()).toFixed(2)}`);
  await ev('document.getElementById("pp").click()'); const q = await cur(); await sleep(2000); const q2 = await cur();
  check(q2 > q + 1 && q2 < q + 3, `play from the seek: ${q.toFixed(2)} -> ${q2.toFixed(2)}`);
  await seek(40); await sleep(1000); const q3 = await cur(); check(q3 > 40.5 && q3 < 42, `seek while playing (to 40 s): clock ${q3.toFixed(2)} 1 s later`);
  await ev('document.getElementById("pp").click()');
  // 3. picture rate and playing = pausing = seeking. For each scene: play 3 s, count the pictures drawn (window.shownPicture = its number) and keep the
  // hash of some of them with their number; later jump (paused, other order, then again on a freshly loaded page) to each number and compare the hash.
  const HASH = 'const H=()=>{const c=document.getElementById("cv"),d=new Uint32Array(c.getContext("2d").getImageData(0,0,512,384).data.buffer);let h=0;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619);return h>>>0;};';
  const fresh = async () => { await nav(base + 'index.html'); for (let i = 0; i < 240 && !(await ev('window.demoReady === true')); i++) await sleep(250); };
  await fresh();   // the checks above left blank text masks in the page
  const kept = [];
  for (const [name, t] of SCENES) {
    const r = JSON.parse(await ev(`(async()=>{${HASH}const k=window.clock;k.currentTime=${t};k.play();await new Promise(r=>setTimeout(r,700));
      const S=new Map();let n0=window.shownPicture,p=n0,cnt=0,fr=0,worst=0,l=performance.now();const a=l;while(performance.now()-a<3000){await new Promise(requestAnimationFrame);fr++;const w=performance.now();worst=Math.max(worst,w-l);l=w;if(window.shownPicture!==p){p=window.shownPicture;cnt++;}}
      const s=(performance.now()-a)/1000;for(let i=0;i<8;i++){await new Promise(requestAnimationFrame);S.set(window.shownPicture,H());}
      k.pause();const m=await import('./fx/compose.js'),B=new Uint8Array(196608),T=[];for(let n=window.shownPicture-60;n<window.shownPicture;n++){const w=performance.now(),q=m.tick(n);m.render(m.positionAt(q),q,B,true);T.push(performance.now()-w);}
      return JSON.stringify({ms:T.slice(1).reduce((x,y)=>x+y)/59,mx:Math.max(...T.slice(1)),pps:cnt/s,refresh:fr/s,worst,late:k.currentTime*60-window.shownPicture,S:[...S]});})()`));
    kept.push(...r.S.map(x => [name, ...x]));
    check(r.pps > 50, `${name} (${t} s): ${r.pps.toFixed(1)} pictures/s, ${r.refresh.toFixed(1)} refreshes/s, longest gap ${r.worst.toFixed(0)} ms; drawing takes ${r.ms.toFixed(1)} ms on average, ${r.mx.toFixed(0)} at most`);
  }
  const jumps = async what => { let bad = []; const L = kept.map((x, i) => [(i * 37) % kept.length, x]).sort((a, b) => a[0] - b[0]);
    for (const [, [name, n, h]] of L) { const v = await ev(`(async()=>{${HASH}window.clock.currentTime=${(n + 0.5) / 60};for(let i=0;i<200&&window.shownPicture!==${n};i++)await new Promise(requestAnimationFrame);return window.shownPicture===${n}?H():-1;})()`); if (v !== h) bad.push(name + ':' + n); }
    check(!bad.length, `${what}: ${kept.length - bad.length} of ${kept.length} pictures seen while playing are identical after a jump to them` + (bad.length ? ' (differ: ' + bad.slice(0, 12).join(' ') + ')' : '')); };
  await jumps('same page, paused');
  await fresh();
  await jumps('freshly loaded page');
  console.log('  load average', os.loadavg().map(x => x.toFixed(1)).join(' '));
  const errs = logs.filter(l => /^error/.test(l));
  check(errs.length === 0, `console errors: ${errs.length}` + (errs.length ? '\n  ' + errs.slice(0, 10).join('\n  ') : ''));
  const warns = logs.filter(l => /^warn/.test(l)); if (warns.length) console.log(`  (${warns.length} console warnings, e.g. ${warns[0].slice(0, 160)})`);
} catch (e) { console.log('FAIL', e.message); fails++; }
console.log(fails ? `${fails} check(s) failed` : 'all checks passed');
quit(fails ? 1 : 0);
