import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { THREE };
export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, k) => a + (b - a) * k;
export const back = (a, b, x) => { const t = clamp((x - a) / (b - a)); const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const mats = new Map();
export const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, ...o })); return mats.get(k); };
export const glowMat = (c, i = 2.2) => { const k = 'g' + c + i; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); return mats.get(k); };
const geos = new Map();
export function box(p, w, h, d, c, x = 0, y = 0, z = 0, r = 0) {
  const k = [w, h, d, r].join();
  if (!geos.has(k)) geos.set(k, r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d));
  const m = new THREE.Mesh(geos.get(k), c && c.isMaterial ? c : mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m;
}
export function cyl(p, r1, r2, h, c, x, y, z, n = 14) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), c && c.isMaterial ? c : mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; }
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { g, w, h }; return t; }
export const FONT = 'Nunito, "Arial Rounded MT Bold", Arial, sans-serif';
export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

let glowT;
export function glow(p, c, s, x, y, z, o = 0.6) {
  glowT ||= canvasTex(128, 128, (g) => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(.12, 'rgba(255,255,255,.55)'); d.addColorStop(.3, 'rgba(255,255,255,.2)'); d.addColorStop(.6, 'rgba(255,255,255,.045)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); });
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: c, blending: THREE.AdditiveBlending, transparent: true, opacity: o, depthWrite: false, fog: false })); m.scale.set(s, s, 1); m.position.set(x, y, z); p.add(m); return m;
}
export function pool(p, c, s, x, z, o = 0.35) {
  glow(p, c, 0.01, 0, -50, 0, 0);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: glowT, color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); p.add(m); return m;
}
export function sign(p, text, w, h, x, y, z, { bg = '#1f5c3a', fg = '#fff', px = 90, ry = 0, em = 0 } = {}) {
  const t = canvasTex(1024, Math.round((1024 * h) / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `900 ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = text.split('\n'); L.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * px * 1.15)); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), em ? new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(em, em, em) }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); m.position.set(x, y, z); m.rotation.y = ry; p.add(m); return m;
}

/* ---------- characters ---------- */
const FACES = {};
export function face(kind) {
  return FACES[kind] ||= canvasTex(256, 256, (g) => {
    g.strokeStyle = g.fillStyle = '#1c1512'; g.lineWidth = 11; g.lineCap = 'round';
    const eye = (x, h = 34, w = 20) => { g.beginPath(); g.ellipse(x, 112, w / 2 + 2, h / 2, 0, 0, 7); g.fill(); g.save(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 4, 102, 4.5, 0, 7); g.fill(); g.restore(); };
    const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };
    if (kind === 'flat') { eye(80, 26); eye(176, 26); g.lineWidth = 9; line(60, 88, 80, 86, 102, 90); line(154, 90, 176, 86, 196, 88); g.lineWidth = 11; line(104, 176, 128, 176, 152, 176); }
    if (kind === 'blink') { line(64, 114, 80, 120, 98, 114); line(158, 114, 176, 120, 192, 114); line(104, 176, 128, 176, 152, 176); }
    if (kind === 'sad') { eye(80); eye(176); g.lineWidth = 9; line(58, 84, 78, 70, 102, 68); line(154, 68, 178, 70, 198, 84); g.lineWidth = 11; line(100, 186, 128, 166, 156, 186); }
    if (kind === 'happy') { line(60, 118, 80, 88, 100, 118); line(156, 118, 176, 88, 196, 118); g.beginPath(); g.moveTo(88, 160); g.lineTo(168, 160); g.quadraticCurveTo(160, 212, 128, 212); g.quadraticCurveTo(96, 212, 88, 160); g.fill(); g.fillStyle = '#e8706c'; g.beginPath(); g.ellipse(128, 200, 20, 10, 0, 0, 7); g.fill(); }
    if (kind === 'smile') { eye(80); eye(176); line(94, 168, 128, 200, 162, 168); }
    if (kind === 'shock') { eye(80, 44, 26); eye(176, 44, 26); g.lineWidth = 9; line(58, 72, 80, 58, 102, 70); line(154, 70, 176, 58, 198, 72); g.beginPath(); g.ellipse(128, 184, 15, 20, 0, 0, 7); g.fill(); }
    if (kind === 'firm') { eye(80, 30); eye(176, 30); g.lineWidth = 11; line(56, 78, 80, 82, 104, 92); line(152, 92, 176, 82, 200, 78); line(102, 178, 128, 172, 154, 174); }
  });
}
const hairStyles = {
  messy(h, c) { const r = rng(5); box(h, 1.42, .5, 1.42, c, 0, .55, -.03, .14); box(h, 1.42, .95, .5, c, 0, .15, -.52, .12); for (let i = 0; i < 15; i++) { const m = box(h, .42, .55, .4, c, -.58 + (i % 5) * .29, .62 + r() * .22, -.5 + Math.floor(i / 3) * .25, .1); m.rotation.set(r() * 1 - .5, r() * 2, r() * 1 - .5); } for (let i = 0; i < 5; i++) { const m = box(h, .32, .46, .2, c, -.54 + i * .27, .4 + (i % 2) * .08, .64, .07); m.rotation.z = (i % 2 ? .3 : -.25); } },
  short(h, c) { box(h, 1.38, .42, 1.38, c, 0, .56, 0, .14); box(h, 1.36, .7, .4, c, 0, .2, -.52, .12); },
  long(h, c) { box(h, 1.42, .42, 1.42, c, 0, .56, 0, .16); box(h, 1.44, 1.9, .42, c, 0, -.35, -.55, .16); box(h, .24, 1.3, .8, c, -.66, -.1, -.2, .1); box(h, .24, 1.3, .8, c, .66, -.1, -.2, .1); box(h, .9, .24, .2, c, -.2, .44, .62, .08); },
  curly(h, c) { const r = rng(9); for (let i = 0; i < 34; i++) { const a = r() * 6.28, q = r(); const m = box(h, .5, .5, .5, c, Math.cos(a) * .55 * q ** .4, .5 + r() * .38, Math.sin(a) * .55 * q ** .4 - .06, .16); m.rotation.set(r() * 3, r() * 3, r() * 3); } box(h, 1.4, .8, .5, c, 0, .2, -.5, .18); },
};
export function makeChar(o) {
  o = { skin: '#e3b48f', hair: '#1d1613', style: 'messy', top: '#777c84', pants: '#2b3245', shoe: '#3b2a20', ...o };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const pivot = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g); return g; };
  const leg = (x) => { const g = pivot(x, 2); box(g, .96, 1.62, .96, o.pants, 0, -.8, 0, .07); box(g, 1.02, .46, 1.16, o.shoe, 0, -1.77, .07, .09); return g; };
  const legL = leg(.5), legR = leg(-.5);
  const torso = pivot(0, 2);
  box(torso, 2, 2, 1, o.top, 0, 1, 0, .08);
  if (o.puffer) for (let i = 0; i < 4; i++) box(torso, 2.2, .56, 1.3, o.puffer, 0, .3 + i * .48, 0, .2);
  if (o.puffer) { box(torso, .5, 1.9, .1, o.top, 0, 1.05, .62, .04); box(torso, 1.5, .42, .5, o.top, 0, 1.98, -.42, .16); }
  else if (o.hood) { box(torso, 1.5, .5, .55, o.top, 0, 1.9, -.5, .18); box(torso, 1.15, .55, .1, o.hood, 0, .55, .5, .05); }
  if (o.sweater) { for (let i = 0; i < 12; i++) { box(torso, .1, .1, .04, i % 2 ? '#fff' : '#ffd34d', -.88 + i * .16, 1.72, .51); box(torso, .1, .1, .04, i % 2 ? '#ffd34d' : '#fff', -.88 + i * .16, .22, .51); } [[.18, 1.42], [.46, 1.2], [.74, .98], [1.0, .76]].forEach(([w, y]) => box(torso, w, .2, .05, '#1f8a4c', 0, y, .52)); box(torso, .16, .2, .05, '#6b4326', 0, .55, .52); box(torso, .16, .16, .06, '#ffd34d', 0, 1.56, .53); [[-.2, .8, '#ff5757'], [.18, 1, '#4db2ff'], [.02, 1.22, '#ffd34d']].forEach(([x, y, c]) => box(torso, .1, .1, .05, c, x, y, .55)); }
  if (o.pack) { box(torso, 1.45, 1.6, .7, o.pack, 0, 1.05, -.95, .2); box(torso, 1.1, .7, .3, o.pack, 0, .75, -1.35, .12); box(torso, .22, 1.7, .08, o.pack, -.62, 1.1, .66, .03); box(torso, .22, 1.7, .08, o.pack, .62, 1.1, .66, .03); }
  const sleeve = o.puffer || o.top;
  const arm = (x) => { const g = new THREE.Group(); g.position.set(x, 1.78, 0); torso.add(g); if (o.puffer) for (let i = 0; i < 3; i++) box(g, 1.02, .56, 1.02, sleeve, 0, -.06 - i * .5, 0, .18); else box(g, .94, 1.6, .94, sleeve, 0, -.55, 0, .08); box(g, .84, .5, .84, o.mitt || o.skin, 0, -1.52, 0, .14); return g; };
  const armL = arm(1.5), armR = arm(-1.5);
  const head = new THREE.Group(); head.position.set(0, 2.62, 0); torso.add(head);
  box(head, 1.28, 1.24, 1.28, o.skin, 0, 0, 0, .22);
  const fm = new THREE.MeshStandardMaterial({ map: face('flat'), transparent: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2 }); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), fm); f.position.set(0, -.04, .648); head.add(f);
  hairStyles[o.style](head, o.hair);
  if (o.toque) { box(head, 1.52, .4, 1.52, o.toque2 || o.toque, 0, .42, 0, .14); box(head, 1.42, .62, 1.42, o.toque, 0, .82, 0, .3); box(head, .46, .46, .46, '#f4f1ea', 0, 1.3, 0, .2); }
  if (o.antlers) for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * .42, .85, 0); a.rotation.z = -s * .35; head.add(a); box(a, .16, .95, .16, '#8a5a33', 0, .4, 0, .05); const b = box(a, .14, .5, .14, '#8a5a33', s * .2, .5, 0, .05); b.rotation.z = -s * .9; const d = box(a, .13, .4, .13, '#8a5a33', -s * .15, .72, 0, .05); d.rotation.z = s * .8; }
  if (o.antlers) box(head, 1.46, .14, .3, '#c8362f', 0, .8, 0, .05);
  if (o.party) { const p = new THREE.Mesh(new THREE.ConeGeometry(.5, 1.15, 20), new THREE.MeshStandardMaterial({ map: canvasTex(128, 64, (g) => { ['#ff4d8d', '#ffd34d', '#4dc3ff', '#ff4d8d'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 32, 0, 32, 64); }); }) })); p.position.set(.1, 1.35, 0); p.rotation.z = -.12; head.add(p); glow(head, '#ffd34d', .5, .17, 1.95, 0, .5); }
  if (o.scarf) { box(torso, 1.62, .46, 1.42, o.scarf, 0, 2.06, 0, .2); const s = box(torso, .5, 1.25, .18, o.scarf, .42, 1.4, .72, .06); s.rotation.z = .06; box(torso, .5, .16, .2, '#fff', .45, .98, .73, .04); }
  const c = { root, body, legL, legR, torso, armL, armR, head, o, face: (k) => { fm.map = face(k); } };
  c.pose = (p = {}) => { legL.rotation.x = p.lL || 0; legR.rotation.x = p.lR || 0; armL.rotation.set(p.aL || 0, 0, p.aLz ?? .04); armR.rotation.set(p.aR || 0, 0, p.aRz ?? -.04); torso.rotation.set(p.lean || 0, p.tw || 0, p.roll || 0); head.rotation.set(p.hx || 0, p.hy || 0, p.hz || 0); body.position.y = p.y || 0; };
  c.walk = (t, { A = .6, k = 1, ph = 0, hy = -.45, hx = 0, lean = .04, arm = .8 } = {}) => {
    const u = Math.cos(2 * Math.PI * t + ph), th = A * k * Math.asin(.94 * u) / Math.asin(.94);
    c.pose({ lL: th, lR: -th, aL: -th * arm, aR: th * arm, y: 2 * (Math.cos(th) - 1), lean, tw: th * .1, hy: hy - th * .1, hx: hx + .035 * Math.cos(4 * Math.PI * t + ph), hz: .02 * u });
  };
  c.at = (x, y, z, ry = 0) => { root.position.set(x, y, z); root.rotation.y = ry; return c; };
  c.idle = (t, p = {}) => c.pose({ y: 0, aL: .05 * Math.sin(t * 2), aR: -.05 * Math.sin(t * 2 + 1), hy: .05 * Math.sin(t), ...p });
  return c;
}

/* ---------- text bubbles that melt ---------- */
export function makeBubble(text, w = 4.6, col = '#2f8bff', fg = '#ffffff') {
  const px = 86, probe = document.createElement('canvas').getContext('2d'); probe.font = `900 ${px}px ${FONT}`;
  const lines = text.split('\n'), tw = Math.max(...lines.map((l) => probe.measureText(l).width));
  const W = Math.ceil(tw + 150), H = Math.ceil(lines.length * px * 1.12 + 110);
  const tex = canvasTex(W, H, (g) => { g.shadowColor = 'rgba(0,10,40,.35)'; g.shadowBlur = 12; g.shadowOffsetY = 5; g.fillStyle = col; rr(g, 18, 14, W - 36, H - 46, Math.min(74, (H - 46) / 2)); g.fill(); g.beginPath(); g.moveTo(W - 130, H - 40); g.quadraticCurveTo(W - 50, H - 34, W - 36, H - 8); g.quadraticCurveTo(W - 24, H - 60, W - 62, H - 80); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = 'rgba(255,255,255,.96)'; rr(g, 34, 14, W - 68, 26, 13); g.fill(); for (let x = 60; x < W - 60; x += 47) { g.beginPath(); g.arc(x, 24, 15 + ((x * 7) % 9), 0, 7); g.fill(); } g.fillStyle = fg; g.font = `900 ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, W / 2, 24 + (H - 60) / 2 + (i - (lines.length - 1) / 2) * px * 1.12)); });
  const h = (w * H) / W, nx = 44, ny = 12, geo = new THREE.PlaneGeometry(w, h, nx, ny); geo.translate(0, h / 2, 0);
  const base = geo.attributes.position.array.slice();
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false })); m.renderOrder = 5;
  const g = new THREE.Group(); g.add(m);
  const drops = []; const r = rng(text.length * 31 + 7);
  for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.07 + r() * .07, 10, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, fog: false })); d.userData = { x: (r() - .5) * w * .85, t: .1 + r() * .6, v: r() }; g.add(d); drops.push(d); }
  g.userData.h = h; g.userData.mat = m.material;
  g.melt = (k, floor = -4) => {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) { const x = base[i], v = base[i + 1] / h; const n = .55 + .45 * Math.sin(x * 4.1 + 1.3) * Math.sin(x * 2.3 + text.length); const sag = Math.pow(k, 1.4) * h * (.75 * v + (1 - v) * n * .95 * (1 - k * .6)); p[i] = x * (1 + .12 * k * (1 - v)) + .05 * k * Math.sin(v * 9 + x * 3); p[i + 1] = v * h - sag; }
    geo.attributes.position.needsUpdate = true; m.material.opacity = 1 - ss(.62, 1, k);
    for (const d of drops) { const a = clamp((k - d.userData.t) / .45); d.visible = a > 0 && a < 1; d.position.set(d.userData.x, lerp(0, floor, a * a), .05); d.scale.set(1, 1.5, 1); d.material.opacity = 1 - ss(.7, 1, a); }
  };
  g.melt(0); return g;
}
