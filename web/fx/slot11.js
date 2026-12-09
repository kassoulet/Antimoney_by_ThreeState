// Slot 11 (orders 12-14): 102 flat meshes (material type 199 = custom face draw 0x403d30: flat colour 0x82, pixels SET) seen by a keyframe camera. Frame 0x403e30, keyframes 0x4110b0 (26 x {time, pos xyz, target xyz},
// Catmull-Rom Hermite 0x404010/0x4043b0, tension 0.5, time = ftol((now-t0)*18*0.001) % 250, note y/z are swapped before 0x409a71), fov 20, palette level
// max(0x82, ftol(255 - (now-t0)*0.125)). The meshes are read at init (0x403d70) from a chunk stream in the EXE (0x411464, 0x3619 bytes) by loadMeshes() below.
import { renderScene } from './scene3d.js';
import { camera } from './engine3d.js';
import { lookAt } from './slot18.js';
const f = Math.fround;
const KEYS = [
[0,-53.008399963378906,-9.944499969482422,13.473999977111816,-4.407599925994873,76.7522964477539,2.444999933242798],
[10,-67.58059692382812,-12.599800109863281,13.473999977111816,3.6833999156951904,56.4276008605957,0.9573000073432922],
[20,-81.66699981689453,-16.778499603271484,13.473999977111816,5.628799915313721,30.568300247192383,1.7381999492645264],
[30,-94.87950134277344,-25.933300018310547,13.659299850463867,-4.559899806976318,15.997200012207031,4.48330020904541],
[40,-107.33429718017578,-43.05390167236328,14.307999610900879,-21.388599395751953,7.576099872589111,7.240200042724609],
[50,-118.68389892578125,-45.753501892089844,13.473999977111816,-29.611299514770508,-0.5814999938011169,8.417499542236328],
[60,-129.59500122070312,-13.67389965057373,9.009099960327148,-29.86750030517578,-6.313300132751465,8.515999794006348],
[70,-139.68739318847656,31.364599227905273,3.2572999000549316,-48.00429916381836,-8.283300399780273,7.975900173187256],
[80,-146.9477996826172,51.53350067138672,0.7329999804496765,-62.5723991394043,-1.795799970626831,6.797800064086914],
[90,-153.58140563964844,30.29210090637207,3.6229000091552734,-60.93619918823242,-7.152699947357178,7.464000225067139],
[100,-160.12649536132812,-11.186100006103516,9.253600120544434,-60.209598541259766,-15.224499702453613,8.700400352478027],
[110,-162.06959533691406,-54.158199310302734,14.849300384521484,-66.01020050048828,-26.712400436401367,10.454299926757812],
[120,-154.89700317382812,-79.88130187988281,17.634300231933594,-65.22239685058594,-36.035499572753906,11.633299827575684],
[130,-125.4052963256836,-73.55970001220703,14.83329963684082,-38.161598205566406,-24.93790054321289,9.887399673461914],
[140,-82.38269805908203,-47.68000030517578,8.680399894714355,6.258500099182129,-1.3906999826431274,8.49899959564209],
[150,-54.303199768066406,-24.423200607299805,3.9133999347686768,41.516300201416016,2.510499954223633,13.567000389099121],
[160,-62.294700622558594,-12.835200309753418,2.0397000312805176,36.60969924926758,-21.888099670410156,13.700300216674805],
[170,-86.23819732666016,-4.307000160217285,2.4130001068115234,9.43970012664795,-32.56679916381836,9.277099609375],
[180,-94.8042984008789,6.017600059509277,7.344799995422363,-5.961699962615967,-39.8843994140625,7.386600017547607],
[190,-89.00640106201172,19.237499237060547,18.135400772094727,-13.966099739074707,-45.918800354003906,7.017300128936768],
[200,-93.75550079345703,23.53619956970215,24.238800048828125,-22.00279998779297,-44.448699951171875,9.08590030670166],
[210,-114.79100036621094,17.066200256347656,22.8617000579834,-32.50120162963867,-38.72779846191406,12.118499755859375],
[220,-140.2550048828125,7.265100002288818,19.482999801635742,-48.51369857788086,-32.24810028076172,14.767499923706055],
[230,-169.04049682617188,-5.034299850463867,14.60319995880127,-71.60600280761719,-27.493900299072266,16.045900344848633],
[240,-200.04010009765625,-18.99920082092285,8.722599983215332,-100.54959869384766,-26.58289909362793,15.36520004272461],
[250,-232.1468963623047,-33.79690170288086,2.3415000438690186,-132.78439331054688,-29.8341007232666,12.8951997756958]
];
// 0x404010 (keys sorted by time): A = last key <= t, K0 = key before A, B = key after A, C = key after B (missing neighbours repeat the nearest, as in the loops of the original)
export function keyframe(t, tn = f(0.5)) {
  const K = KEYS, first = K[0], last = K[K.length - 1];
  let A = first, K0 = first, B = first, C = first;
  for (const k of K) if (k[0] <= t && k[0] > A[0]) A = k;
  for (const k of K) if (k[0] < A[0] && k[0] >= K0[0]) K0 = k;
  for (const k of K) if (k[0] > B[0]) B = k;
  for (const k of K) if (k[0] > A[0] && k[0] < B[0]) B = k;
  for (const k of K) if (k[0] > C[0]) C = k;
  for (const k of K) if (k[0] > B[0] && k[0] < C[0]) C = k;
  const dt = B[0] - A[0];
  if (!dt) return A.slice(1).map(f);
  const s = f((t - A[0]) / dt), s2 = f(s * s), s3 = f(s2 * s), L1 = f(s3 + s3);
  const h00 = f(f(L1 - f(s2 * 3)) + 1), h01 = f(f(s2 * 3) + f(s3 * -2)), h10 = f(f(s3 - f(s2 + s2)) + s), h11 = f(s3 - s2);
  return [1, 2, 3, 4, 5, 6].map(c => {
    const v0 = f(A[c]), v1 = f(B[c]), v2 = f(f(f(B[c]) - f(K0[c])) * tn), v3 = f(f(f(C[c]) - f(A[c])) * tn);
    return f(f(f(f(h11 * v3) + f(h10 * v2)) + f(h01 * v1)) + f(h00 * v0));
  });
}
export const level = dt => Math.max(0x82, Math.trunc(f(255 - f(dt * f(0.125)))));
// Mesh loader = 0x407d80/0x407dd3 + chunk handlers (table 0x4151d8). The stream is a list of chunks {u8 id, u16 length (header included)};
// the reader (0x40bcc0..0x40bd4d) keeps a 16-bit position. Known ids: 0x10 = group (two u16 skipped, then child chunks), 0x20 = mesh
// (0x407ba5: u8 nv, u16 nf, nv x 3 coordinates, nf x 3 u8 vertex indices stored in reverse order; each coordinate is an s16 divided
// by 255 with idiv, i.e. truncated to an integer, then fild), 0x30 = camera, 0x40 = nothing. After each chunk the position jumps to its end.
// The mesh handler also draws 6 rand() per face for face UVs (scaled by the constant at 0x410388); type 199 never reads them, so they are not kept here.
export function loadMeshes(stream) {
  const M = [], u16 = p => stream[p] | stream[p + 1] << 8, s16 = p => (u16(p) << 16) >> 16;
  const walk = (pos, end) => {
    while (pos < end) {
      const id = stream[pos], len = u16(pos + 1); let p = pos + 3;
      if (id === 0x10) walk(p + 4, pos + len);
      else if (id === 0x20) {
        const nv = stream[p], nf = u16(p + 1); p += 3;
        const V = [], F = [];
        for (let k = 0; k < nv; k++, p += 6) V.push([(s16(p) / 255) | 0, (s16(p + 2) / 255) | 0, (s16(p + 4) / 255) | 0]);   // integer quotient (no -0: fild of 0 is +0)
        for (let k = 0; k < nf; k++, p += 3) F.push({ i: [stream[p + 2], stream[p + 1], stream[p]], flag3c: false, type: 199 });
        M.push({ V, faces: F, ang: [0, 0, 0], pos: [0, 0, 0], euler: true, wire: false });
      }
      pos = (pos + len) & 0xffff;
    }
  };
  walk(0, stream.length);
  return M;
}
export const MESH_STREAM = [0x411464, 0x3619];
const CF = camera(512, 384, 20, 0.75);
export function cameraAt(dt) {
  const t = Math.trunc(f(f(dt * 18) * f(0.001))) % 250, [x, y, z, tx, ty, tz] = keyframe(t);
  return { M: lookAt([x, z, y], [tx, tz, ty]), pos: [x, z, y], fx: CF.fx, fy: CF.fy, cx: 256, cy: 192, near: 1 };
}
export const render = (meshes, dt, buf) => renderScene(meshes, cameraAt(dt), buf, 0);
