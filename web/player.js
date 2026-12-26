import { render, tick, positionAt, RATE as FPS, setRows, setMask, setStrips, setSlot11, setMask16, setStrips23, setOverlay14, setText3, setGrainText } from './fx/compose.js';
import { build as buildImages13 } from './fx/fx13.js';
import { loadExeData, bytes } from './fx/exedata.js';
import { loadMeshes, MESH_STREAM } from './fx/slot11.js';
import { renderSong, songHash, RATE } from './audio/music.js';
import { Rand } from './fx/rand.js';
const cv = document.getElementById('cv'), g = cv.getContext('2d'), pp = document.getElementById('pp'), sk = document.getElementById('seek'), tm = document.getElementById('tm');
const img = g.createImageData(512, 384), px = new Uint32Array(img.data.buffer), idx = new Uint8Array(512 * 384);
// Audio: the ported synth renders the whole pass (sample bank precalc + MXM player, web/audio/) into one AudioBuffer at load; the clock is the
// buffer position (seek = restart the buffer at an offset). The song's own row table drives the scene script.
let shown = -1;   // number of the picture on the canvas
const SONG_S = 179.5, actx = new AudioContext({ sampleRate: RATE });
let song = null, src = null, t0 = 0, pausedAt = 0;
const au = window.clock = {
  get currentTime() { return src ? Math.min(actx.currentTime - t0, SONG_S) : pausedAt; },
  set currentTime(t) { const playing = !!src; if (playing) stop(); pausedAt = Math.max(0, Math.min(t, SONG_S)); if (playing) start(); },
  get paused() { return !src; },
  play() { actx.resume(); start(); }, pause() { stop(); },
};
function start() {
  src = actx.createBufferSource(); src.buffer = song; src.connect(actx.destination);
  t0 = actx.currentTime - pausedAt; src.start(0, pausedAt);
  const me = src; src.onended = () => { if (src === me) { pausedAt = SONG_S; src = null; pp.textContent = 'play'; } };
}
// a pause leaves the clock in the middle of the picture on screen, so the pause itself and a later jump to that time show the same picture
function stop() { if (!src) return; pausedAt = au.currentTime; if (shown >= 0 && Math.abs(pausedAt * FPS - shown) < 3) pausedAt = Math.min(SONG_S, (shown + 0.5) / FPS); const s = src; src = null; s.stop(); }
loadExeData('assets/exedata.bin').then(() => new Promise(ok => setTimeout(ok, 0))).then(() => {
  buildImages13(); setSlot11(loadMeshes(bytes(...MESH_STREAM)));
  const S = renderSong(new Rand(1).rand, SONG_S);   // the precalc draws the first 187408 rand() values (compose.js PRECALC_RAND)
  song = actx.createBuffer(2, S.left.length, RATE); song.copyToChannel(S.left, 0); song.copyToChannel(S.right, 1);
  setRows(S.rows); shown = -1; window.songInfo = { rows: S.rows, lead: S.lead, frames: S.left.length, hash: songHash(S.left, S.right) };   // for tools/fftest.mjs
  window.demoReady = true; pp.disabled = false; pp.textContent = 'play';
});
// slot 4 mask: the original draws "3" (Arial, 255 px, bold; GDI via 0x40bd9a) into a 256x256 buffer and keeps pixels > 0x20; approximated with canvas text
{ const c = document.createElement('canvas'); c.width = c.height = 256; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.font = 'bold 255px Arial, sans-serif'; t.textAlign = 'center'; t.textBaseline = 'top'; t.fillText('3', 128, -30);
  const d = t.getImageData(0, 0, 256, 256).data, m = new Uint8Array(65536); for (let i = 0; i < 65536; i++) m[i] = d[4 * i + 3] > 0x20 ? 0xff : 0; setMask(m); }
// slot 18 strips: Impact 160 px words centred in a 512x160 buffer, 0xc8 where there is text (0x4047b9)
setStrips(['work', 'consume', 'sleep'].map(w => { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.font = '160px Impact, sans-serif'; t.textAlign = 'center'; t.textBaseline = 'top'; t.fillText(w, 256, 0);
  const d = t.getImageData(0, 0, 512, 160).data, m = new Uint8Array(0x14000); for (let i = 0; i < 0x14000; i++) m[i] = d[4 * i + 3] ? 0xc8 : 0; return m; }));
// slot 16 mask: "anti" (Arial bold 31 px) centred in 128x32 (GDI via 0x40bd9a); slot 23 strips: five 1536x16 Courier 16 px lines (0x65 where there is text), approximated with canvas text
{ const c = document.createElement('canvas'); c.width = 128; c.height = 32; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.font = 'bold 31px Arial, sans-serif'; t.textAlign = 'center'; t.textBaseline = 'top'; t.fillText('anti', 64, 0);
  const d = t.getImageData(0, 0, 128, 32).data; setMask16(Uint8Array.from({ length: 4096 }, (_, i) => d[4 * i + 3] > 0x7f ? 0xff : 0)); }
setStrips23(['This is me underneath a pile of naked, heaving, sweaty women -- the ticking center of a 12 megaton sex bomb, drugged, drunk, a Parliment filter cigarette dangling out of my mouth as the entire naked world writhes and licks and rubs itself all over me.  I\'m tempted, but somehow, I think that the full service, in-room entertainment might leave me feeling a bit empty.',
  'How I got here is a plane picked me up in Austin and dropped me off in the middle of the desert, and a taxi drove me into this little dinky oasis town called Las Vegas.   There are castles.  There are pirate ships.  There are lions and tigers.  It\'s Disneyland, except instead of giant stuffed cartoon characters on every corner, we\'ve got giant, stuffed hookers.',
  'I get to the hotel where my friends and I, we\'ve registered as \'the web geeks,\' and we\'ve all got suites that are larger than most of our apartments.  Each suite comes with a stocked bar and two televisions and there are signs everywhere for dial-a-hooker.  Hos-To-Gos.   Never let it be said that Vegas doesn\'t provide for it\'s visitors. ',
  'With an erect nipple caught on your eyelid, there isn\'t much you can do besides enjoy. This is me underneath a pile of naked, heaving, sweaty women -- the ticking center of a 12 megaton sex bomb, drugged, drunk, a Parliment filter cigarette dangling out of my mouth as the entire naked world writhes and licks and rubs itself all over me.',
  'Less than an  hour after I step off the plane, I\'ve got a cigarette in my mouth, a flask of wiskey in my pocket, and I\'ve already blown my entire life savings on the magical video poker machines which whisper to me as I walk by, You can Win, You can Win, You can Win, but as soon as I slide my crinkled $20 into the slot, it just winks at me in giant red letters:'].map(w => {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 16; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.font = '16px Courier New, Courier, monospace'; t.textBaseline = 'top'; t.fillText(w, 0, 0);
  const d = t.getImageData(0, 0, 1536, 16).data; return Uint8Array.from({ length: 0x6000 }, (_, i) => d[4 * i + 3] > 0x7f ? 0x65 : 0); }));
// slot 14 overlay (0x4058d7): "heavy" Impact 150 px at (60,40), "TRAFFIC" Impact 200 px at (0,120), "reported" Impact 50 px at (0,270) in a 512x384 buffer, bytes (b&1)*0x65; canvas approximation
{ const c = document.createElement('canvas'); c.width = 512; c.height = 384; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.textBaseline = 'top';
  for (const [w, sz, x, y] of [['heavy', 150, 60, 40], ['TRAFFIC', 200, 0, 120], ['reported', 50, 0, 270]]) { t.font = sz + 'px Impact, sans-serif'; t.fillText(w, x, y); }
  const d = t.getImageData(0, 0, 512, 384).data; setOverlay14(Uint8Array.from({ length: 512 * 384 }, (_, i) => d[4 * i + 3] > 0x7f ? 0x65 : 0)); }
// slot 3 text overlay (GDI Impact, CreateFont height 200 = cell height -> em ~164 px, TextOut at (x,0) on a 3584x200 DIB; byte = (coverage & 1) * 0x65, so only the LSB of the antialiased coverage survives): canvas approximation, same LSB rule
setText3([['i am not feeling so coca cola today', 512], ['work consume sleep '.repeat(4), 0]].map(([w, x]) => { const c = document.createElement('canvas'); c.width = 3584; c.height = 200; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.font = '164px Impact, sans-serif'; t.textBaseline = 'alphabetic'; t.fillText(w, x, 165);
  const d = t.getImageData(0, 0, 3584, 200).data; return Uint8Array.from({ length: 3584 * 200 }, (_, i) => (d[4 * i + 3] & 1) * 0x65); }));
pp.disabled = true; pp.textContent = 'loading...';
// slot 24 grain texture text: "3state" and "antimoney" 600 times each, Courier height 10 (cell height; weight 100, antialiased), centred at the
// rand() points of the init chain (compose.js); only bit 0 of the coverage is kept. GDI in the original: canvas approximation of the glyphs.
setGrainText(P => { const c = document.createElement('canvas'); c.width = 512; c.height = 768; const t = c.getContext('2d'); t.fillStyle = '#fff'; t.font = '9px "Courier New", Courier, monospace'; t.textAlign = 'center'; t.textBaseline = 'top';
  for (const { word, x, y } of P) t.fillText(word, x, y);
  const d = t.getImageData(0, 0, 512, 768).data; return Uint8Array.from({ length: 512 * 768 }, (_, i) => d[4 * i + 3]); });
// The picture clock: FPS (60) pictures per second. The original has no limiter and never waits for the vertical blank, so the monitor's refresh is the
// most it can show; the EXE does not say which one (SetDisplayMode without a rate), 60 Hz is our choice. Picture n is a function of n only.
// While playing, the AudioContext time moves in steps (one per audio block), so it is smoothed with the page's clock: the picture time runs on
// performance.now() and is pulled gently towards the audio time (at once when they are more than 60 ms apart). Paused: the audio position itself.
let vt = 0, last = 0;
function pictureTime(now) {
  const a = au.currentTime, dt = (now - last) / 1000; last = now;
  if (au.paused) return vt = a;
  const err = a - (vt + dt);
  return vt = Math.abs(err) > 0.06 ? a : Math.max(vt, Math.min(SONG_S, vt + dt + err * 0.05));
}
function draw() {
  // the next picture is taken when it is due within 0.4 pictures either way, so a 60 Hz screen gets one new picture per refresh although the clocks drift
  const x = pictureTime(performance.now()) * FPS, ahead = x - (shown + 1);
  const n = au.paused || shown < 0 || Math.abs(ahead) > 1.4 ? Math.floor(x + 1e-6) : ahead > -0.4 ? shown + 1 : shown;
  if (n !== shown) {
    shown = n; const ms = tick(n), v = render(positionAt(ms), ms, idx, true);   // video clock = audio + 800 ms (the exact offset is machine dependent in the original)
    for (let i = 0; i < idx.length; i++) px[i] = idx[i] < v ? 0xffffffff : 0xff000000;
    g.putImageData(img, 0, 0); window.shownPicture = n;
  }
  tm.textContent = au.currentTime.toFixed(1); if (document.activeElement !== sk) sk.value = au.currentTime * 10;
  requestAnimationFrame(draw);
}
pp.onclick = () => { if (au.paused && au.currentTime >= SONG_S) au.currentTime = 0; au.paused ? au.play() : au.pause(); pp.textContent = au.paused ? 'play' : 'pause'; };
sk.oninput = () => { au.currentTime = sk.value / 10; };
// Size modes. The picture is always 512x384 and always shown at 4:3: the 1024x512 box is 2:1, so the picture fills its height and gets black bars on the sides.
// Fullscreen uses the Fullscreen API; when the browser refuses it (an embedded frame without allowfullscreen, or a headless window that is never
// focused) the player keeps the same layout by filling the viewport (class "fill", Escape leaves it).
const player = document.getElementById('player'), size = document.getElementById('size');
let wide = false, fill = false;
const realFull = () => !!document.fullscreenElement;
// in the 2:1 box the picture is sized here (CSS cannot take 100% of a height it also derives from an aspect ratio): it keeps 4:3 and is
// letterboxed, so a window narrower than 1024 gets a smaller picture instead of a cropped one
function fitPicture() {
  const st = document.getElementById('stage'), cv = document.getElementById('cv');
  if (!player.classList.contains('wide') || realFull() || fill) { cv.style.width = cv.style.height = ''; return; }
  let w = Math.round(st.clientHeight * 4 / 3);
  if (w > st.clientWidth) w = st.clientWidth;
  cv.style.width = w + 'px'; cv.style.height = Math.round(w * 3 / 4) + 'px';
}
function applyMode() {
  const full = realFull() || fill;
  player.classList.toggle('wide', wide && !full);
  player.classList.toggle('fill', fill && !realFull());
  document.body.classList.toggle('filling', fill && !realFull());
  fitPicture();
  size.value = full ? 'full' : wide ? 'wide' : 'native';
}
async function enterFull() {
  try { if (!player.requestFullscreen || realFull()) throw 0; await player.requestFullscreen(); }
  catch { fill = true; }
  applyMode();
}
function leaveFull() {
  fill = false;
  if (realFull()) document.exitFullscreen().catch(() => {}); // fullscreenchange calls applyMode
  else applyMode();
}
size.onchange = () => {
  const m = size.value;
  if (m === 'full') enterFull();
  else { const wasFull = realFull() || fill; wide = m === 'wide'; wasFull ? leaveFull() : applyMode(); }
};
document.addEventListener('fullscreenchange', applyMode);
addEventListener('resize', fitPicture);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && fill) leaveFull(); });
applyMode();
draw();
