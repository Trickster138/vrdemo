import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* =====================================================================
   SPACESHIP APARTMENT — a cozy futuristic bedroom inside a spaceship.
   WebXR experience for Meta Quest 3 browser (plus desktop preview).
   Three.js r169 via CDN import map — no build step required.
   ===================================================================== */

/* ---------------- palette / layout constants ---------------- */
const COL = {
  panel:     '#272c38',
  panelLine: '#1a1e28',
  metal:     0x4a5164,
  darkMetal: 0x2a2f3b,
  purple:    0x8b5cf6,   // violet accent strips
  blue:      0x4aa8ff,   // cool blue accents / floor edges
  amber:     0xffb45e,   // warm highlights
  warmLight: 0xffc98f,   // interior warm lighting
  coolSpace: 0x7fb2ff,   // starlight through the window
};

const ROOM = { W: 7.0, D: 8.0, H: 3.2 };   // width (x), depth (z), height (y)
// Curved panoramic window: cylinder arc that bulges outward past the front wall.
// Chord endpoints land exactly on the front wall plane (x = ±2.5, z = -4).
const WIN  = { R: 3.204, CZ: -1.996 };

/* ---------------- renderer / scene / camera rig ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
if (renderer.xr.setFoveation) renderer.xr.setFoveation(1);   // Quest perf: foveated rendering
document.body.appendChild(renderer.domElement);

const vrButton = VRButton.createButton(renderer);
vrButton.style.bottom = '20px';
document.body.appendChild(vrButton);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04050a);
scene.fog = new THREE.FogExp2(0x090b12, 0.038);   // gentle interior haze (space objects use fog:false)

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 400);
camera.position.set(0, 1.6, 2.4);                 // desktop preview pose — XR headset overrides this

const rig = new THREE.Group();                    // player rig — locomotion & snap-turn move this
rig.add(camera);
scene.add(rig);

// Desktop fallback controls (disabled while presenting)
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1.35, -0.6);
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.maxDistance = 4.5;
orbit.minDistance = 0.4;
renderer.xr.addEventListener('sessionstart', () => { orbit.enabled = false; });
renderer.xr.addEventListener('sessionend',   () => { orbit.enabled = true;  });

// Environment map → nice reflections on metals & the glossy floor
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
}

/* ---------------- canvas-texture helpers (no external assets) ---------------- */
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* Hull wall panels: gradient shading, seams and rivets */
function makePanelTexture(base = COL.panel) {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // seams (vertical + horizontal grooves)
    g.strokeStyle = COL.panelLine; g.lineWidth = 3;
    for (let i = 1; i < 4; i++) { const x = i * w / 4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let j = 1; j < 2; j++) { const y = j * h / 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;   // seam highlight
    for (let i = 1; i < 4; i++) { const x = i * w / 4 + 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    // rivets along seams
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (let i = 0; i <= 4; i++) {
      const x = Math.min(Math.max(i * w / 4, 12), w - 12);
      for (let y = 24; y < h; y += 64) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
    }
    for (let j = 0; j <= 2; j++) {
      const y = Math.min(Math.max(j * h / 2, 12), h - 12);
      for (let x = 24; x < w; x += 64) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/* Dark glossy floor with faint blue grid lines */
function makeFloorTexture() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#0a0c11'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {                       // subtle speckle noise
      g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.03).toFixed(3) + ')';
      g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
    g.strokeStyle = 'rgba(96,148,255,0.17)'; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      const x = i * w / 8; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      const y = i * h / 8; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
    g.strokeStyle = 'rgba(96,148,255,0.30)'; g.lineWidth = 3;   // brighter major lines
    for (let i = 0; i <= 2; i++) {
      const x = i * w / 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      const y = i * h / 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
  });
}

/* Soft round dot — used for stars & dust particles */
function makeDotTexture() {
  return canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0.0, 'rgba(255,255,255,1)');
    r.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    r.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
}

/* Nebula blob: layered radial gradients in purple/blue/pink */
function makeNebulaTexture(tint = [139, 92, 246]) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const blobs = [[.5, .5, .5], [.38, .44, .3], [.62, .56, .33], [.5, .34, .26], [.44, .62, .27]];
    for (const [bx, by, br] of blobs) {
      const rr = g.createRadialGradient(bx * w, by * h, 0, bx * w, by * h, br * w);
      const jitter = () => Math.round((Math.random() - 0.5) * 50);
      rr.addColorStop(0, `rgba(${tint[0] + jitter()},${tint[1] + jitter()},${tint[2] + jitter()},0.30)`);
      rr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rr; g.fillRect(0, 0, w, h);
    }
  });
}

/* Gas-giant planet banding */
function makePlanetTexture() {
  return canvasTexture(512, 256, (g, w, h) => {
    const bands = ['#2b2350', '#4a3a78', '#6b4f9e', '#3d3163', '#8a6bb8', '#2b2350', '#54418a'];
    for (let i = 0; i < bands.length * 3; i++) {
      const y = i * h / (bands.length * 3);
      g.fillStyle = bands[i % bands.length];
      g.fillRect(0, y - 2, w, h / (bands.length * 3) + 4);
    }
    for (let i = 0; i < 5000; i++) {                       // storm speckle
      g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05).toFixed(3) + ')';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 1);
    }
    const shade = g.createLinearGradient(0, 0, w, 0);      // baked terminator shading
    shade.addColorStop(0.55, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(2,3,8,0.9)');
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
  });
}

/* =====================================================================
   ROOM SHELL — glossy floor, paneled walls/ceiling, accent light strips
   ===================================================================== */
const dotTex = makeDotTexture();
const metalMat     = new THREE.MeshStandardMaterial({ color: COL.metal,     metalness: 0.85, roughness: 0.35 });
const darkMetalMat = new THREE.MeshStandardMaterial({ color: COL.darkMetal, metalness: 0.75, roughness: 0.45 });

/* Pulsing/breathing accent strips — registered here, animated in the render loop */
const pulseMats = [];   // { mat, base, amp, speed, phase }
function stripMat(color, { base = 2.2, amp = 0.6, speed = 0.7, phase = 0 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x10131a, emissive: color, emissiveIntensity: base, roughness: 0.4 });
  pulseMats.push({ mat, base, amp, speed, phase });
  return mat;
}

/* Objects the controller ray can "touch" (meshes with a userData.onSelect handler) */
const interactables = [];

/* ---- floor: reflective/glossy dark with grid lines ---- */
const floorTex = makeFloorTexture();
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(ROOM.W / 4, ROOM.D / 4);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(ROOM.W, ROOM.D),
  new THREE.MeshStandardMaterial({ map: floorTex, metalness: 0.6, roughness: 0.18, envMapIntensity: 1.3 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

/* ---- ceiling & walls: sleek riveted panels ---- */
function panelMaterial(w, h, base) {
  const t = makePanelTexture(base);
  t.repeat.set(Math.max(1, Math.round(w / 2.4)), Math.max(1, Math.round(h / 1.8)));
  return new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.5 });
}

const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.W, ROOM.D), panelMaterial(ROOM.W, ROOM.D, '#1b1f29'));
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = ROOM.H;
scene.add(ceiling);

function addWall(w, h, pos, rotY, base) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), panelMaterial(w, h, base));
  m.position.copy(pos); m.rotation.y = rotY;
  scene.add(m);
  return m;
}
const HW = ROOM.W / 2, HD = ROOM.D / 2;
addWall(ROOM.W, ROOM.H, new THREE.Vector3(0, ROOM.H / 2,  HD), Math.PI);          // back wall (faces -z)
addWall(ROOM.D, ROOM.H, new THREE.Vector3(-HW, ROOM.H / 2, 0),  Math.PI / 2);     // left wall
addWall(ROOM.D, ROOM.H, new THREE.Vector3( HW, ROOM.H / 2, 0), -Math.PI / 2);     // right wall
// front-wall segments flanking the curved window (window chord spans x = ±2.5)
const segW = HW - 2.5;
addWall(segW, ROOM.H, new THREE.Vector3(-(2.5 + segW / 2), ROOM.H / 2, -HD), 0);
addWall(segW, ROOM.H, new THREE.Vector3( (2.5 + segW / 2), ROOM.H / 2, -HD), 0);

/* ---- accent light strips: cool blue/purple along floor edges & corners ---- */
function addStrip(len, color, pos, rotY = 0, opts) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, 0.02), stripMat(color, opts));
  mesh.position.copy(pos); mesh.rotation.y = rotY;
  scene.add(mesh);
  return mesh;
}
// floor-edge strips (skip the window arc region on the front wall)
addStrip(ROOM.W - 0.1, COL.purple, new THREE.Vector3(0, 0.05, HD - 0.06), 0,           { phase: 0.0 });
addStrip(ROOM.D - 0.1, COL.blue,   new THREE.Vector3(-HW + 0.06, 0.05, 0), Math.PI / 2, { phase: 1.3 });
addStrip(ROOM.D - 0.1, COL.purple, new THREE.Vector3(HW - 0.06, 0.05, 0),  Math.PI / 2, { phase: 2.6 });
// short front-edge strips beside the window ends
addStrip(segW - 0.05, COL.blue, new THREE.Vector3(-(2.5 + segW / 2), 0.05, -HD + 0.06), 0, { phase: 0.7 });
addStrip(segW - 0.05, COL.blue, new THREE.Vector3( (2.5 + segW / 2), 0.05, -HD + 0.06), 0, { phase: 1.9 });
// vertical corner accent strips (purple) — room corners
for (const [x, z] of [[-HW + 0.07, -HD + 0.07], [HW - 0.07, -HD + 0.07], [-HW + 0.07, HD - 0.07], [HW - 0.07, HD - 0.07]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, ROOM.H * 0.86, 0.035), stripMat(COL.purple, { phase: x + z, speed: 0.5 }));
  m.position.set(x, ROOM.H / 2, z);
  scene.add(m);
}

/* ---- ceiling cove: warm amber breathing strips along both long edges ---- */
addStrip(ROOM.W - 0.4, COL.amber, new THREE.Vector3(0, ROOM.H - 0.10,  HD - 0.12), 0, { base: 1.6, amp: 0.5, speed: 0.35 });
addStrip(ROOM.W - 0.4, COL.amber, new THREE.Vector3(0, ROOM.H - 0.10, -HD + 0.12), 0, { base: 1.6, amp: 0.5, speed: 0.35, phase: 2 });

/* ---- rug (cozy touch) with soft glowing rim ---- */
const rug = new THREE.Mesh(
  new THREE.CircleGeometry(1.25, 48),
  new THREE.MeshStandardMaterial({ color: 0x171c2a, roughness: 1 })
);
rug.rotation.x = -Math.PI / 2;
rug.position.set(-0.2, 0.012, -0.6);
rug.receiveShadow = true;
scene.add(rug);
const rugRim = new THREE.Mesh(
  new THREE.TorusGeometry(1.25, 0.012, 8, 72),
  stripMat(COL.purple, { base: 1.0, amp: 0.4, speed: 0.4 })
);
rugRim.rotation.x = -Math.PI / 2;
rugRim.position.set(-0.2, 0.02, -0.6);
scene.add(rugRim);

/* ---- door outline on the back wall (amber glow frame) ---- */
{
  const doorX = -0.5, dz = HD - 0.03;
  const sL = stripMat(COL.amber, { base: 1.4, amp: 0.2, speed: 0.3 });
  const sR = stripMat(COL.amber, { base: 1.4, amp: 0.2, speed: 0.3, phase: 1 });
  const left  = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.1, 0.035), sL);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.1, 0.035), sR);
  const top   = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.035, 0.035), sL);
  left.position.set(doorX - 0.485, 1.05, dz); right.position.set(doorX + 0.485, 1.05, dz); top.position.set(doorX, 2.1, dz);
  scene.add(left, right, top);
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 2.06),
    new THREE.MeshStandardMaterial({ color: 0x14171f, metalness: 0.6, roughness: 0.5 }));
  slab.position.set(doorX, 1.03, dz + 0.005); slab.rotation.y = Math.PI;   // faces into the room (-z)
  scene.add(slab);
}

/* =====================================================================
   CURVED PANORAMIC WINDOW — floor-to-ceiling glass arc on the front wall
   ===================================================================== */
const winGroup = new THREE.Group();
winGroup.position.set(0, ROOM.H / 2, WIN.CZ);   // cylinder axis: vertical, centred at z = CZ
scene.add(winGroup);

const halfSpan = Math.asin(2.5 / WIN.R);                  // arc spans x = ±2.5 on the front wall plane
const thetaStart = Math.PI - halfSpan;
const thetaLength = halfSpan * 2;

// glass (viewed from inside → BackSide)
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x9fc4ff, metalness: 0, roughness: 0.08,
  transparent: true, opacity: 0.07, side: THREE.BackSide, envMapIntensity: 0.6, depthWrite: false,
});
winGroup.add(new THREE.Mesh(
  new THREE.CylinderGeometry(WIN.R, WIN.R, ROOM.H, 64, 1, true, thetaStart, thetaLength), glassMat));

// frame arcs (top & bottom) built along the same circle via TubeGeometry
class ArcCurve extends THREE.Curve {
  getPoint(t, target = new THREE.Vector3()) {
    const th = thetaStart + t * thetaLength;
    return target.set(Math.sin(th) * WIN.R, 0, Math.cos(th) * WIN.R);
  }
}
for (const y of [-ROOM.H / 2 + 0.045, ROOM.H / 2 - 0.045]) {
  const arc = new THREE.Mesh(new THREE.TubeGeometry(new ArcCurve(), 64, 0.05, 10), darkMetalMat);
  arc.position.y = y;
  winGroup.add(arc);
}
// glowing sill strip along the bottom of the glass (breathing blue)
const sillArc = new THREE.Mesh(
  new THREE.TubeGeometry(new ArcCurve(), 64, 0.018, 8),
  stripMat(COL.blue, { base: 2.0, amp: 0.7, speed: 0.5 })
);
sillArc.position.y = -ROOM.H / 2 + 0.11;
winGroup.add(sillArc);

// vertical struts across the glass
for (const off of [-halfSpan * 0.62, 0, halfSpan * 0.62]) {
  const th = Math.PI + off;
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, ROOM.H, 0.12), metalMat);
  strut.position.set(Math.sin(th) * (WIN.R - 0.03), 0, Math.cos(th) * (WIN.R - 0.03));
  strut.rotation.y = th;   // +z of the box points radially outward
  winGroup.add(strut);
}

/* =====================================================================
   SPACE EXTERIOR — parallax starfields, nebulae, a gas giant & meteors.
   All materials use fog:false so the room haze never touches them.
   ===================================================================== */
const space = new THREE.Group();
scene.add(space);

function starLayer(count, size, speed) {
  const pos = new Float32Array(count * 3);
  const colArr = new Float32Array(count * 3);
  const tints = [[1, 1, 1], [0.75, 0.85, 1], [0.85, 0.75, 1], [1, 0.9, 0.75]];
  for (let i = 0; i < count; i++) {
    const r = 55 + Math.random() * 75;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(THREE.MathUtils.randFloatSpread(2));
    pos[i * 3]     = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.7 + 8;           // bias toward the window view
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const t = tints[(Math.random() * tints.length) | 0];
    const b = 0.5 + Math.random() * 0.5;
    colArr.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  const mat = new THREE.PointsMaterial({
    size, map: dotTex, vertexColors: true, transparent: true, opacity: 0.95,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData = { speed, baseOpacity: 0.95 };
  space.add(pts);
  return pts;
}
// two layers rotating at different speeds → slow parallax drift
const starsA = starLayer(2400, 1.5, 0.0038);
const starsB = starLayer(1700, 0.8, 0.0016);

/* nebula sprites */
const nebulaMats = [];
for (const [tint, x, y, z, s] of [
  [[139, 92, 246], -35, 22, -85, 90], [[74, 130, 255], 30, 14, -95, 110],
  [[216, 110, 240], 5, 34, -105, 80], [[90, 200, 255], -12, 6, -70, 60],
]) {
  const mat = new THREE.SpriteMaterial({
    map: makeNebulaTexture(tint), transparent: true, opacity: 0.18,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, rotation: Math.random() * 6.28,
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(x, y, z); sp.scale.setScalar(s);
  sp.userData.spin = (Math.random() - 0.5) * 0.01;
  nebulaMats.push(mat);
  space.add(sp);
}

/* distant gas giant + halo */
const planetMat = new THREE.MeshBasicMaterial({ map: makePlanetTexture(), transparent: true, opacity: 1, fog: false });
const planet = new THREE.Mesh(new THREE.SphereGeometry(17, 48, 32), planetMat);
planet.position.set(-36, 12, -80);
planet.rotation.z = 0.18;
space.add(planet);
const halo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeNebulaTexture([150, 110, 255]), transparent: true, opacity: 0.22,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
}));
halo.position.copy(planet.position); halo.scale.setScalar(72);
space.add(halo);

/* cool starlight pouring through the window (scaled by brightness UI) */
const spaceLight = new THREE.DirectionalLight(COL.coolSpace, 0.6);
spaceLight.position.set(0, 5, -18);
scene.add(spaceLight);

/* shooting stars — occasional streaks across the window view */
const meteorMat = new THREE.LineBasicMaterial({ color: 0xd8e8ff, transparent: true, opacity: 0, fog: false });
const meteorGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const meteor = new THREE.Line(meteorGeo, meteorMat);
space.add(meteor);
const meteorState = { active: false, nextAt: 2.5, t: 0, dur: 1.4, pos: new THREE.Vector3(), vel: new THREE.Vector3() };

function updateMeteor(time, dt) {
  const s = meteorState;
  if (!s.active) {
    if (time > s.nextAt) {
      s.active = true; s.t = 0;
      s.pos.set(THREE.MathUtils.randFloatSpread(40), THREE.MathUtils.randFloat(6, 24), -70);
      s.vel.set(THREE.MathUtils.randFloat(-18, 18), THREE.MathUtils.randFloat(-10, -4), 6).multiplyScalar(3.2);
    }
    return;
  }
  s.t += dt;
  if (s.t >= s.dur) { s.active = false; s.nextAt = time + 3.5 + Math.random() * 6; meteorMat.opacity = 0; return; }
  const head = s.pos.clone().addScaledVector(s.vel, s.t);
  const tail = head.clone().addScaledVector(s.vel.clone().normalize(), -4.5);
  meteorGeo.setFromPoints([head, tail]);
  meteorMat.opacity = Math.sin((s.t / s.dur) * Math.PI) * 0.9;
}

/* interior dust motes drifting in the haze */
const DUST_N = 160;
const dustPos = new Float32Array(DUST_N * 3);
const dustSpeed = new Float32Array(DUST_N);
for (let i = 0; i < DUST_N; i++) {
  dustPos.set([THREE.MathUtils.randFloatSpread(ROOM.W - 0.6), Math.random() * ROOM.H, THREE.MathUtils.randFloatSpread(ROOM.D - 0.6)], i * 3);
  dustSpeed[i] = 0.02 + Math.random() * 0.05;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  size: 0.02, map: dotTex, color: 0x9db8ff, transparent: true, opacity: 0.4,
  depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
}));
scene.add(dust);

function updateDust(dt) {
  const p = dustGeo.attributes.position.array;
  for (let i = 0; i < DUST_N; i++) {
    p[i * 3 + 1] += dustSpeed[i] * dt;
    if (p[i * 3 + 1] > ROOM.H) p[i * 3 + 1] = 0.05;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

/* =====================================================================
   CABIN LIGHTING — warm interior lights (toggleable) + always-on accents
   ===================================================================== */
const hemisphere = new THREE.HemisphereLight(0x3a4468, 0x191225, 0.5);
scene.add(hemisphere);

// main warm ceiling spot — the only shadow caster (Quest-friendly)
const cabinSpot = new THREE.SpotLight(COL.warmLight, 26, 10, 0.95, 0.65, 1.8);
cabinSpot.position.set(0.3, ROOM.H - 0.08, 0.4);
cabinSpot.target.position.set(-0.2, 0, -0.4);
cabinSpot.castShadow = true;
cabinSpot.shadow.mapSize.set(1024, 1024);
cabinSpot.shadow.bias = -0.0006;
scene.add(cabinSpot, cabinSpot.target);

// bedside warm lamp (registered for the light toggle)
const bedLamp = new THREE.PointLight(COL.warmLight, 1.6, 3.2, 2);

/* =====================================================================
   BED — low-profile futuristic platform with ambient underglow
   ===================================================================== */
const GLOW_COLORS = [COL.purple, COL.blue, COL.amber];
let glowIdx = 0;

const bedGroup = new THREE.Group();
bedGroup.position.set(2.45, 0, 2.85);            // back-right corner, head against the back wall
scene.add(bedGroup);

// floating platform (gap underneath for the underglow)
const bedBase = new THREE.Mesh(new RoundedBoxGeometry(1.95, 0.3, 2.15, 4, 0.05),
  new THREE.MeshStandardMaterial({ color: COL.darkMetal, metalness: 0.75, roughness: 0.45, emissive: COL.purple, emissiveIntensity: 0 }));
bedBase.position.y = 0.26;
bedBase.castShadow = true;
bedGroup.add(bedBase);

// underglow: emissive plane on the floor + a point light beneath the bed
const glowStripMat = stripMat(GLOW_COLORS[0], { base: 2.4, amp: 0.5, speed: 0.9 });
const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.05), glowStripMat);
glowPlane.rotation.x = -Math.PI / 2;
glowPlane.position.y = 0.025;
bedGroup.add(glowPlane);
const underGlow = new THREE.PointLight(GLOW_COLORS[0], 2.6, 3.4, 2);
underGlow.position.set(0, 0.16, 0);
bedGroup.add(underGlow);

// mattress / duvet / pillows (soft rounded boxes)
const mattress = new THREE.Mesh(new RoundedBoxGeometry(1.82, 0.24, 2.0, 4, 0.08),
  new THREE.MeshStandardMaterial({ color: 0x9aa3b8, roughness: 0.95 }));
mattress.position.y = 0.52; mattress.castShadow = true;
bedGroup.add(mattress);

const duvet = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.17, 1.3, 4, 0.07),
  new THREE.MeshStandardMaterial({ color: 0x2c3a5e, roughness: 1 }));
duvet.position.set(0, 0.6, -0.32); duvet.castShadow = true;
bedGroup.add(duvet);

const pillowMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e4, roughness: 1 });
for (const dx of [-0.45, 0.45]) {
  const p = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.15, 0.38, 4, 0.06), pillowMat);
  p.position.set(dx, 0.68, 0.72);
  p.rotation.y = dx > 0 ? -0.12 : 0.1;
  bedGroup.add(p);
}

// headboard panel on the back wall with a warm amber strip + lamp light
const headboard = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.05, 0.06, 3, 0.02), metalMat);
headboard.position.set(2.45, 0.95, ROOM.D / 2 - 0.06);
scene.add(headboard);
const headStrip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.035, 0.02), stripMat(COL.amber, { base: 1.8, amp: 0.4, speed: 0.4 }));
headStrip.position.set(2.45, 1.5, ROOM.D / 2 - 0.09);
scene.add(headStrip);
bedLamp.position.set(2.45, 1.35, ROOM.D / 2 - 0.5);
scene.add(bedLamp);

// touch the bed platform → cycle underglow colour
const glowCycle = { t: 0 };
bedBase.userData.onSelect = () => {
  glowIdx = (glowIdx + 1) % GLOW_COLORS.length;
  const c = new THREE.Color(GLOW_COLORS[glowIdx]);
  glowStripMat.emissive.copy(c);
  underGlow.color.copy(c);
  glowCycle.t = 0.5;                              // brief pulse feedback
};

/* =====================================================================
   DESK AREA — sleek console desk + holographic floating displays
   ===================================================================== */
const deskGroup = new THREE.Group();
deskGroup.position.set(-2.15, 0, ROOM.D / 2 - 0.42);   // against the back wall, left of the door
scene.add(deskGroup);

const deskTop = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.05, 0.68, 3, 0.015), metalMat);
deskTop.position.y = 0.74;
deskTop.castShadow = true;
deskGroup.add(deskTop);
for (const dx of [-1.02, 1.02]) {                      // side panels
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.6), darkMetalMat);
  leg.position.set(dx, 0.37, 0);
  deskGroup.add(leg);
}
// amber glow strip under the desk's front edge
const deskStrip = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.03, 0.02), stripMat(COL.amber, { base: 1.6, amp: 0.5, speed: 0.45, phase: 1 }));
deskStrip.position.set(0, 0.68, -0.33);                // front edge faces the room (-z)
deskGroup.add(deskStrip);

// keyboard slab + mug (cozy IKEA touch)
const kb = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.02, 0.2, 2, 0.008),
  new THREE.MeshStandardMaterial({ color: 0x1c212c, emissive: COL.blue, emissiveIntensity: 0.25, roughness: 0.6 }));
kb.position.set(0.1, 0.775, -0.08);
deskGroup.add(kb);
const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 20),
  new THREE.MeshStandardMaterial({ color: 0xd8dbe2, roughness: 0.7 }));
mug.position.set(-0.75, 0.815, -0.1);
deskGroup.add(mug);

/* ---- holographic screens (glowing canvas planes with a bob animation) ---- */
function makeScreenTexture(title, accentCss, rows) {
  return canvasTexture(512, 384, (g, w, h) => {
    g.fillStyle = 'rgba(6,10,20,0.92)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = accentCss; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = accentCss; g.fillRect(6, 6, w - 12, 54);
    g.fillStyle = '#05070d'; g.font = '700 30px "Courier New", monospace';
    g.fillText(title, 24, 44);
    g.font = '400 26px "Courier New", monospace';
    rows.forEach((row, i) => {
      const y = 108 + i * 52;
      if (typeof row === 'string') { g.fillStyle = '#bfe3ff'; g.fillText(row, 24, y); }
      else { // bar: [label, value 0..1]
        g.fillStyle = '#8fb0d8'; g.fillText(row[0], 24, y);
        g.strokeStyle = accentCss; g.strokeRect(170, y - 24, 300, 26);
        g.fillStyle = accentCss; g.fillRect(173, y - 21, 294 * row[1], 20);
      }
    });
    // scanlines for holo feel
    g.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
  });
}

const screens = [];   // { mesh, glowMat, baseY, phase }
function addScreen(x, title, accentCss, rows, hue) {
  const tex = makeScreenTexture(title, accentCss, rows);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.95, toneMapped: false }));
  scr.position.set(x, 1.52, ROOM.D / 2 - 0.5);
  scr.rotation.y = Math.PI;                            // face into the room (-z)
  scr.rotation.x = -0.06;
  scene.add(scr);

  const glowMat = new THREE.MeshBasicMaterial({       // additive halo behind each screen
    color: hue, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.56), glowMat);
  glow.position.copy(scr.position).z += 0.012;
  glow.rotation.copy(scr.rotation);
  scene.add(glow);

  screens.push({ mesh: scr, glowMat, baseY: scr.position.y, phase: Math.random() * 6.28 });
  // touch a screen → cycle its halo hue + pop feedback
  const hues = [COL.blue, COL.purple, 0x59e0c0, COL.amber];
  let hi = hues.indexOf(hue); if (hi < 0) hi = 0;
  glow.userData.onSelect = () => {
    hi = (hi + 1) % hues.length;
    glowMat.color.setHex(hues[hi]);
    scr.userData.pop = 1;
  };
  interactables.push(glow);
  return { scr, glow };
}

addScreen(-2.85, 'SHIP SYSTEMS', '#4aa8ff', [
  ['HULL', 0.98], ['POWER', 0.87], ['GRAV', 1.0], ['SHIELD', 0.76],
], COL.blue);
addScreen(-2.15, 'LIFE SUPPORT', '#b18cff', [
  'O2   98.2%   NOMINAL', 'CO2  0.04%', 'TEMP 21.5 C', 'HUMIDITY 41%',
], COL.purple);
addScreen(-1.45, 'NAV / COMMS', '#59e0c0', [
  'DEST: LUNA HOM-3', 'ETA  : 3d 04h', ['FUEL', 0.62], 'SIGNAL LOCKED',
], 0x59e0c0);

// cool cyan fill light from the screens
const screenGlow = new THREE.PointLight(0x66d5ff, 1.1, 3.4, 2);
screenGlow.position.set(-2.15, 1.5, ROOM.D / 2 - 1.1);
scene.add(screenGlow);

/* ---- small alien fern in a pot (front-left corner) — touchable ---- */
const plantGroup = new THREE.Group();
plantGroup.position.set(-2.85, 0, -3.05);
scene.add(plantGroup);
const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.3, 20),
  new THREE.MeshStandardMaterial({ color: COL.darkMetal, metalness: 0.75, roughness: 0.45, emissive: 0x59e0c0, emissiveIntensity: 0 }));
pot.position.y = 0.15;
plantGroup.add(pot);
const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f5f, emissive: 0x1a4d3f, emissiveIntensity: 0.8, roughness: 0.7 });
for (let i = 0; i < 7; i++) {
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.5 + Math.random() * 0.3, 6), leafMat);
  const a = (i / 7) * Math.PI * 2;
  leaf.position.set(Math.cos(a) * 0.06, 0.48, Math.sin(a) * 0.06);
  leaf.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * -0.5);
  plantGroup.add(leaf);
}
plantGroup.userData.onSelect = () => { plantGroup.userData.wiggle = 1; };

/* =====================================================================
   INTERACTIVE PANELS — cabin-light toggle & window-brightness console
   ===================================================================== */

/* ---- light switch panel on the back wall ---- */
let cabinOn = true, cabinFactor = 1;      // smoothed factor drives all warm lights
const toggleBtnMat = new THREE.MeshStandardMaterial({ color: 0x241d12, emissive: COL.amber, emissiveIntensity: 1.8, roughness: 0.35 });

{
  const panelGrp = new THREE.Group();
  panelGrp.position.set(0.62, 1.4, ROOM.D / 2 - 0.05);
  panelGrp.rotation.y = Math.PI;                     // face into the room (-z)
  scene.add(panelGrp);

  const backing = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.5, 0.035, 3, 0.012), darkMetalMat);
  panelGrp.add(backing);

  // printed face: label + power glyph ring
  const faceTex = canvasTexture(256, 384, (g, w, h) => {
    g.fillStyle = '#171b24'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,180,94,.5)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#ffcf9a'; g.font = '700 30px "Courier New", monospace'; g.textAlign = 'center';
    g.fillText('CABIN', w / 2, 62); g.fillText('LIGHTS', w / 2, 98);
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.46),
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6 }));
  face.position.z = 0.019;                          // group is flipped → local +z faces into the room
  panelGrp.add(face);

  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.035, 24), toggleBtnMat);
  btn.rotation.x = Math.PI / 2;                     // cap faces local +z (into the room)
  btn.position.set(0, -0.1, 0.035);
  panelGrp.add(btn);
  btn.userData.onSelect = () => { cabinOn = !cabinOn; };
  interactables.push(btn);
}

/* ---- window brightness console near the right end of the window ---- */
let winBrightness = 0.8;
const barCanvas = document.createElement('canvas');
barCanvas.width = 256; barCanvas.height = 320;
const barTex = new THREE.CanvasTexture(barCanvas);
barTex.colorSpace = THREE.SRGBColorSpace;

function drawConsole() {
  const g = barCanvas.getContext('2d'), w = 256, h = 320;
  g.fillStyle = '#10141d'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(74,168,255,.6)'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#9fd0ff'; g.font = '700 26px "Courier New", monospace'; g.textAlign = 'center';
  g.fillText('WINDOW', w / 2, 52); g.fillText('BRIGHTNESS', w / 2, 84);
  // vertical bar meter
  const bx = 98, by = 110, bw = 60, bh = 140;
  g.strokeStyle = '#3a4b66'; g.strokeRect(bx, by, bw, bh);
  const grad = g.createLinearGradient(0, by + bh, 0, by);
  grad.addColorStop(0, '#274a8f'); grad.addColorStop(1, '#9fd0ff');
  g.fillStyle = grad;
  g.fillRect(bx + 3, by + bh - (bh - 6) * winBrightness + 3, bw - 6, (bh - 6) * winBrightness);
  g.fillStyle = '#cfe6ff'; g.font = '700 24px "Courier New", monospace';
  g.fillText(Math.round(winBrightness * 100) + '%', w / 2, by + bh + 38);
  barTex.needsUpdate = true;
}

function setWindowBrightness(v) {
  winBrightness = THREE.MathUtils.clamp(v, 0.1, 1);
  starsA.material.opacity = starsA.userData.baseOpacity * (0.25 + 0.75 * winBrightness);
  starsB.material.opacity = starsB.userData.baseOpacity * (0.25 + 0.75 * winBrightness);
  nebulaMats.forEach((m) => { m.opacity = 0.18 * (0.2 + 0.8 * winBrightness); });
  planetMat.opacity = 0.15 + 0.85 * winBrightness;
  halo.material.opacity = 0.22 * winBrightness;
  spaceLight.intensity = 0.75 * winBrightness;
  drawConsole();
}

{
  const console3d = new THREE.Group();
  console3d.position.set(2.6, 0, -2.85);
  console3d.lookAt(0, 0, 0.6);                       // angled toward the room centre
  scene.add(console3d);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), darkMetalMat);
  post.position.y = 0.475;
  console3d.add(post);

  const panelGrp = new THREE.Group();
  panelGrp.position.set(0, 1.08, 0);
  panelGrp.rotation.x = -0.5;                        // tilt toward the user
  console3d.add(panelGrp);

  const backing = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.56, 0.03, 3, 0.012), darkMetalMat);
  panelGrp.add(backing);

  drawConsole();                                     // paints title + meter (before buttons overlay)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52),
    new THREE.MeshBasicMaterial({ map: barTex, toneMapped: false }));
  face.position.z = 0.017;
  panelGrp.add(face);

  // +/- buttons flanking the meter (canvas labels drawn into the same texture area)
  const mkBtn = (label, cssColor, x) => {
    const tex = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#141926'; g.beginPath(); g.arc(w / 2, h / 2, 58, 0, 7); g.fill();
      g.strokeStyle = cssColor; g.lineWidth = 6; g.stroke();
      g.fillStyle = cssColor; g.font = '700 74px "Courier New", monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w / 2, h / 2 + 4);
    });
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.03, 20),
      [new THREE.MeshStandardMaterial({ color: 0x1a1f2b, roughness: 0.4 }),
       new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
       new THREE.MeshStandardMaterial({ color: 0x1a1f2b })]);
    b.rotation.x = Math.PI / 2;                      // cap faces +z (toward user)
    b.position.set(x, -0.19, 0.03);
    panelGrp.add(b);
    return b;
  };
  const btnPlus  = mkBtn('+', '#7fd4a8',  0.155);
  const btnMinus = mkBtn('−', '#ff9d6b', -0.155);
  btnPlus.userData.onSelect  = () => setWindowBrightness(winBrightness + 0.15);
  btnMinus.userData.onSelect = () => setWindowBrightness(winBrightness - 0.15);
  interactables.push(btnPlus, btnMinus);
}

/* =====================================================================
   RAY INTERACTION — controller rays, hover highlight, trigger select
   ===================================================================== */
// register the remaining touchable objects (group handlers resolve via handlerFor)
interactables.push(bedBase);                       // → cycles bed underglow colour
if (!interactables.includes(pot)) interactables.push(pot);   // pot → plant wiggle via group handler

const ctrlRaycaster = new THREE.Raycaster();
ctrlRaycaster.far = 12;
const tmpMatrix = new THREE.Matrix4();
let hovered = null;
const hoverBase = new Map();                      // mesh → base emissiveIntensity / opacity

/* walk up the parent chain to find a handler (allows touching group children) */
function handlerFor(obj) {
  let o = obj;
  while (o) { if (o.userData.onSelect) return { fn: o.userData.onSelect, root: o }; o = o.parent; }
  return null;
}

function pickFrom(controller) {
  tmpMatrix.identity().extractRotation(controller.matrixWorld);
  ctrlRaycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  ctrlRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpMatrix);
  const hits = ctrlRaycaster.intersectObjects(interactables, false);
  return hits.length ? hits[0] : null;
}

function fire(object) {
  const h = handlerFor(object);
  if (h) h.fn();
}

/* hover highlight: brighten emissive materials / additive halos */
function setHover(mesh) {
  if (hovered === mesh) return;
  if (hovered) {
    const base = hoverBase.get(hovered);
    if (base) {
      const mats = Array.isArray(hovered.material) ? hovered.material : [hovered.material];
      for (const m of mats) {
        if ('emissiveIntensity' in m && m.emissive !== undefined) m.emissiveIntensity = base.e;
        else if (m.transparent) m.opacity = base.o;
      }
    }
  }
  hovered = mesh;
  if (mesh) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const primary = mats.find((m) => ('emissiveIntensity' in m && m.emissive !== undefined) || m.transparent) || mats[0];
    hoverBase.set(mesh, { e: primary.emissiveIntensity ?? 1, o: primary.opacity });
    if ('emissiveIntensity' in primary && primary.emissive !== undefined) primary.emissiveIntensity = Math.max(primary.emissiveIntensity * 2.2, 2.6);
    else primary.opacity = Math.min((primary.opacity ?? 0.9) + 0.15, 1);
  }
}

/* ---- Quest controllers: models + rays ---- */
const controllerModelFactory = new XRControllerModelFactory();
const xrControllers = [];

for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i);
  rig.add(controller);

  // ray beam + tip dot
  const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const rayLine = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({
    color: COL.blue, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
  }));
  rayLine.scale.z = 4;
  controller.add(rayLine);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xbfe0ff, toneMapped: false }));
  controller.add(tip);

  controller.userData.rayLine = rayLine;
  controller.addEventListener('connected', (e) => { controller.userData.inputSource = e.data; });
  controller.addEventListener('disconnected', () => { controller.userData.inputSource = null; });
  controller.addEventListener('selectstart', () => {
    initAudio();
    const hit = pickFrom(controller);
    if (hit) fire(hit.object);
    pulseHaptics(controller, 0.6, 70);
  });

  xrControllers.push(controller);

  // rendered Quest controller model on the grip
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(controllerModelFactory.createControllerModel(grip));
  rig.add(grip);
}

function pulseHaptics(controller, intensity, ms) {
  const gp = controller.userData.inputSource && controller.userData.inputSource.gamepad;
  if (gp && gp.hapticActuators && gp.hapticActuators[0]) gp.hapticActuators[0].pulse(intensity, ms);
}

/* per-frame hover + ray-length update while presenting */
function updateRayHover() {
  let best = null;
  for (const c of xrControllers) {
    const hit = pickFrom(c);
    c.userData.rayLine.scale.z = hit ? hit.distance : 4;
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  setHover(best ? best.object : null);
}

// desktop fallback: click to activate whatever the mouse points at
const mouseNDC = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  initAudio();
  mouseNDC.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ctrlRaycaster.setFromCamera(mouseNDC, camera);
  const hits = ctrlRaycaster.intersectObjects(interactables, false);
  if (hits.length) fire(hits[0].object);
});

/* =====================================================================
   LOCOMOTION — left stick glides, right stick snap-turns (45°)
   ===================================================================== */
const UP = new THREE.Vector3(0, 1, 0);
let snapCooldown = 0;

function snapTurn(dir) {
  const camPos = new THREE.Vector3();
  camera.getWorldPosition(camPos);
  rig.position.sub(camPos).applyAxisAngle(UP, dir * Math.PI / 4).add(camPos);
  rig.rotation.y += dir * Math.PI / 4;
}

/* Quest exposes thumbsticks at axes[2],[3] (standard mapping); some profiles use [0],[1].
   Pick whichever pair carries more signal so both layouts work. */
function stickOf(gp) {
  const a = gp.axes;
  const m01 = Math.abs(a[0] || 0) + Math.abs(a[1] || 0);
  const m23 = (a.length >= 4 ? Math.abs(a[2]) + Math.abs(a[3]) : -1);
  return (m23 > m01) ? [a[2], a[3]] : [a[0] || 0, a[1] || 0];
}

function updateLocomotion(dt) {
  const session = renderer.xr.getSession();       // NB: r169 has getSession(), not .session
  if (!session) return;
  let mx = 0, my = 0, sx = 0;
  for (const src of session.inputSources) {
    const gp = src.gamepad;
    if (!gp || gp.axes.length < 2) continue;
    const [x, y] = stickOf(gp);
    if (src.handedness === 'left')  { mx = x; my = y; }
    else if (src.handedness === 'right') { sx = x; }
  }
  const dz = (v) => (Math.abs(v) > 0.15 ? v : 0);
  mx = dz(mx); my = dz(my);

  if (mx || my) {                       // smooth glide relative to head yaw
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    rig.position.addScaledVector(fwd, -my * 1.6 * dt);
    rig.position.addScaledVector(right, mx * 1.6 * dt);
    // keep the player inside the room (simple AABB clamp)
    rig.position.x = THREE.MathUtils.clamp(rig.position.x, -HW + 0.45, HW - 0.45);
    rig.position.z = THREE.MathUtils.clamp(rig.position.z, -HD + 1.35, HD - 0.45);
  }

  snapCooldown -= dt;
  sx = dz(sx);
  if (Math.abs(sx) > 0.7 && snapCooldown <= 0) {
    snapTurn(Math.sign(sx));
    snapCooldown = 0.4;
  }
}

/* =====================================================================
   AMBIENCE — low spaceship hum + filtered air noise (starts on first touch/click)
   ===================================================================== */
let audio = null;
function initAudio() {
  if (audio) { audio.ctx.resume(); return; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 2.0);   // fade the ship in
  master.connect(ctx.destination);

  // deep engine hum: two detuned oscillators through a lowpass
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 130; lp.Q.value = 0.8;
  lp.connect(master);
  for (const [freq, gainVal] of [[46, 0.5], [92.7, 0.22]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gainVal;
    osc.connect(g); g.connect(lp); osc.start();
  }

  // ventilation air: looped noise through a slowly-wandering bandpass
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = 0.6;
  const ng = ctx.createGain(); ng.gain.value = 0.22;
  noise.connect(bp); bp.connect(ng); ng.connect(master); noise.start();

  // slow LFO wanders the air filter → living ship feel
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
  const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 120;
  lfo.connect(lfoAmt); lfoAmt.connect(bp.frequency); lfo.start();

  audio = { ctx, master };
}

/* =====================================================================
   MAIN LOOP
   ===================================================================== */
const clock = new THREE.Clock();

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  /* space exterior: parallax starfields, nebula drift, meteors */
  starsA.rotation.y += starsA.userData.speed * dt;
  starsB.rotation.y -= starsB.userData.speed * dt;
  for (const child of space.children) {
    if (child.isSprite && child.userData.spin !== undefined) child.material.rotation += child.userData.spin * dt;
  }
  updateMeteor(time, dt);
  updateDust(dt);

  /* pulsing / breathing accent strips */
  for (const p of pulseMats) {
    p.mat.emissiveIntensity = p.base + Math.sin(time * p.speed * Math.PI * 2 + p.phase) * p.amp;
  }

  /* bed underglow touch feedback */
  if (glowCycle.t > 0) {
    glowCycle.t -= dt;
    const k = Math.max(glowCycle.t, 0) / 0.5;
    glowStripMat.emissiveIntensity = 2.4 + k * 3;
    underGlow.intensity = 2.6 + k * 4;
  }

  /* holographic screens: gentle bob + click "pop" */
  for (const s of screens) {
    s.mesh.position.y = s.baseY + Math.sin(time * 0.9 + s.phase) * 0.012;
    if (s.mesh.userData.pop > 0) {
      s.mesh.userData.pop = Math.max(0, s.mesh.userData.pop - dt * 3);
      const k = s.mesh.userData.pop;
      s.mesh.scale.setScalar(1 + k * 0.07);
      s.glowMat.opacity = 0.32 + k * 0.4;
    }
  }

  /* plant wiggle on touch */
  if (plantGroup.userData.wiggle > 0) {
    plantGroup.userData.wiggle = Math.max(0, plantGroup.userData.wiggle - dt * 1.5);
    const w = plantGroup.userData.wiggle;
    plantGroup.rotation.z = Math.sin(time * 28) * 0.12 * w;
  }

  /* cabin light toggle: smooth fade of all warm interior lights */
  cabinFactor += ((cabinOn ? 1 : 0) - cabinFactor) * Math.min(1, dt * 5);
  cabinSpot.intensity = 26 * (0.04 + 0.96 * cabinFactor);
  hemisphere.intensity = 0.12 + 0.38 * cabinFactor;
  bedLamp.intensity = 1.6 * cabinFactor;
  screenGlow.intensity = 0.5 + 0.6 * cabinFactor;
  toggleBtnMat.emissiveIntensity = cabinOn ? 1.8 : 0.25;

  /* interaction & locomotion */
  if (renderer.xr.isPresenting) {
    updateRayHover();
    updateLocomotion(dt);
  } else if (orbit.enabled) {
    orbit.update();
  }

  renderer.render(scene, camera);
}

/* ---------------- resize + start ---------------- */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

setWindowBrightness(winBrightness);   // apply initial UI/state sync
renderer.setAnimationLoop(animate);
