// Roue 3D. L'angle « tapis » a (sens horaire vu du dessus) correspond à (cos a, sin a) en (x, z).
import * as T from '../lib/three.min.js';
import { WHEEL, colorOf } from './rules.js';

const TAU = Math.PI * 2, STEP = TAU / 37, OMEGA = .55;
const BALL = .023, TRACK = .846, POCKET = .462, FLOOR = -.118;
const LAND = 6.6; // instant (s) où la bille atteint les cases
const HOPS = [.52, .4, .3, .2];
export const SETTLED = LAND + HOPS.reduce((a, b) => a + b);

// Le canvas déborde de son cadre pour que l'ombre et le zoom ne soient jamais coupés.
const OVERSCAN = 1.36, FOV = 2 * Math.atan(Math.tan(Math.PI / 12) * OVERSCAN) * 180 / Math.PI;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = t => t * t * (3 - 2 * t);
const rand = seed => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };

// Profil du bol (rayon, hauteur), de l'extérieur vers le cylindre.
const BOWL = [[.98, -.2], [1.03, -.16], [1.045, -.02], [1.04, .07], [1.015, .115], [.975, .13], [.93, .127], [.9, .11], [.886, .085],
  [.88, .05], [.868, .022], [.846, .008], [.82, .012], [.808, .02], [.8, .012], [.72, -.022], [.645, -.052], [.636, -.075]];
function surface(r) {
  if (r < .53) return lerp(FLOOR, -.082, clamp((r - .5) / .03));
  if (r < .64) return lerp(-.082, -.055, (r - .53) / .11);
  if (r < .8) return lerp(-.052, .012, (r - .645) / .155);
  return .01;
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function wood(base, dark, seed) {
  const t = canvas(1024, 512, (g, w, h) => {
    const r = rand(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const y = r() * h, amp = 2 + r() * 7, ph = r() * TAU, k = 1 + Math.floor(r() * 3);
      g.strokeStyle = r() < .72 ? dark : '#c98a55';
      g.globalAlpha = .03 + r() * .13; g.lineWidth = .5 + r() * 2.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * TAU * k + ph) * amp + Math.sin(x / w * TAU * 5 + ph * 2) * 1.5);
      g.stroke();
    }
    for (let i = 0; i < 2600; i++) { // pores
      g.globalAlpha = .12 + r() * .2; g.fillStyle = dark;
      g.fillRect(r() * w, r() * h, 4 + r() * 16, .8);
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(4, 1);
  return t;
}

// Dessus du cylindre : anneau des numéros et fonds de cases, projeté à plat.
const RED = '#a5121d', BLACK = '#0d0c0d', GREEN = '#0b6b3c', R_TEX = .64;
function rotorTexture() {
  return canvas(2048, 2048, (g, w) => {
    const k = w / 2 / R_TEX;
    g.translate(w / 2, w / 2);
    WHEEL.forEach((n, i) => {
      const a = i * STEP;
      g.fillStyle = { red: RED, black: BLACK, zero: GREEN }[colorOf(n)];
      g.beginPath(); g.arc(0, 0, .64 * k, a - STEP / 2 - .001, a + STEP / 2 + .001); g.arc(0, 0, .38 * k, a + STEP / 2, a - STEP / 2, true); g.fill();
      g.save();
      g.rotate(a + Math.PI / 2);
      g.fillStyle = '#f6eddb'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${.064 * k}px "Bodoni Moda", Georgia, serif`;
      g.fillText(n, 0, -.583 * k);
      g.restore();
    });
    const ring = (r, lw) => { g.strokeStyle = '#d9b46a'; g.lineWidth = lw * k; g.beginPath(); g.arc(0, 0, r * k, 0, TAU); g.stroke(); };
    ring(.632, .006); ring(.533, .006);
    g.lineWidth = .0035 * k; g.strokeStyle = '#d9b46a';
    for (let i = 0; i < 37; i++) {
      const a = (i + .5) * STEP;
      g.beginPath(); g.moveTo(Math.cos(a) * .533 * k, Math.sin(a) * .533 * k); g.lineTo(Math.cos(a) * .632 * k, Math.sin(a) * .632 * k); g.stroke();
    }
  });
}

// Surface de révolution dont l'UV est la projection vue du dessus.
function planarLathe(points) {
  const g = new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), 148);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / R_TEX / 2 + .5, .5 - p.getZ(i) / R_TEX / 2);
  return g;
}

function studio(renderer) {
  // Environnement de reflets : pièce sombre, grandes lampes chaudes au-dessus de la table.
  const s = new T.Scene();
  s.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.MeshBasicMaterial({ color: 0x14100d, side: T.BackSide })));
  const lamp = (x, y, z, w, h, c, k) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  lamp(-3, 6, -3.5, 3.4, 1.3, 0xffdcaa, 13); lamp(4.2, 6, -4.6, 1.5, 2, 0xffe6c4, 6);
  lamp(0, 5, 6, 4, .7, 0xffc98a, 6); lamp(-7, 1.5, 2, 1, 4, 0x9fc4d8, 1.8); lamp(7, 2, 3, 1, 4, 0xffb070, 2);
  const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(s, .03).texture;
  pm.dispose();
  return tex;
}

export class Wheel {
  constructor(el, { onSound = () => {} } = {}) {
    this.el = el; this.onSound = onSound;
    this.last = 0; this.spin = null; this.zoom = 0;
    const renderer = this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    el.append(renderer.domElement);
    this.scene = new T.Scene();
    this.scene.environment = studio(renderer);
    this.scene.environmentIntensity = .75;
    this.camera = new T.PerspectiveCamera(FOV, 1, .1, 20);
    this.build();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    renderer.setAnimationLoop(() => this.frame());
  }

  build() {
    const { scene } = this;
    const key = new T.SpotLight(0xffe2b8, 34, 0, .5, .6, 2);
    key.position.set(-1.5, 3.6, -1.3); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .006; key.shadow.radius = 4;
    key.shadow.camera.near = 1; key.shadow.camera.far = 8;
    scene.add(key, key.target, new T.HemisphereLight(0xffe9cf, 0x20140c, .5));

    const brass = new T.MeshStandardMaterial({ color: 0xd8a94f, metalness: 1, roughness: .2 });
    const lacquer = (map, extra) => new T.MeshPhysicalMaterial({ map, roughness: .42, clearcoat: 1, clearcoatRoughness: .07, side: T.DoubleSide, ...extra });
    const mesh = (geo, mat, parent = scene) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    const lathe = pts => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 128);
    const hoop = (r, y, w, parent) => { const m = mesh(new T.TorusGeometry(r, w, 10, 160), brass, parent); m.rotation.x = Math.PI / 2; m.position.y = y; return m; };

    mesh(lathe(BOWL.slice(0, 9)), lacquer(wood('#5d2614', '#1c0804', 7)));
    mesh(lathe(BOWL.slice(8, 15)), lacquer(wood('#33140b', '#0d0402', 21)));
    mesh(lathe(BOWL.slice(14)), lacquer(wood('#7a3a1c', '#2a0f06', 33)));
    hoop(.888, .088, .0055); hoop(.804, .016, .005); hoop(.641, -.056, .006);

    // Losanges déflecteurs, alternativement radiaux et tangentiels.
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + .2, m = mesh(new T.SphereGeometry(1, 4, 2), brass);
      m.material = brass.clone(); m.material.flatShading = true;
      m.scale.set(i % 2 ? .05 : .019, .024, i % 2 ? .019 : .05);
      m.position.set(Math.cos(a) * .722, -.008, Math.sin(a) * .722);
      m.rotation.set(0, -a, 0);
    }

    const rotor = this.rotor = new T.Group();
    scene.add(rotor);
    this.ringTex = rotorTexture();
    mesh(planarLathe([[.636, -.056], [.533, -.078], [.524, -.1], [.512, FLOOR], [.415, FLOOR - .004], [.398, -.1], [.392, -.072]]),
      new T.MeshPhysicalMaterial({ map: this.ringTex, roughness: .55, clearcoat: .25, clearcoatRoughness: .3, side: T.DoubleSide }), rotor);
    const frets = new T.InstancedMesh(new T.BoxGeometry(.128, .04, .0055), brass, 37), o = new T.Object3D();
    for (let i = 0; i < 37; i++) {
      const a = (i + .5) * STEP;
      o.position.set(Math.cos(a) * .462, -.1, Math.sin(a) * .462); o.rotation.y = -a; o.updateMatrix(); frets.setMatrixAt(i, o.matrix);
    }
    frets.castShadow = frets.receiveShadow = true;
    rotor.add(frets);
    hoop(.533, -.078, .004, rotor); hoop(.394, -.072, .006, rotor);
    mesh(lathe([[.394, -.072], [.34, -.05], [.24, -.005], [.15, .03], [.1, .042]]), lacquer(wood('#6b2d17', '#1f0a05', 51)), rotor);
    hoop(.245, -.004, .004, rotor);
    // Tourelle en laiton tourné et ses quatre bras.
    mesh(lathe([[.112, .03], [.115, .045], [.085, .058], [.05, .07], [.036, .095], [.034, .125], [.052, .14], [.058, .155], [.046, .172], [.026, .185], [.02, .205], [.03, .222], [.032, .236], [.022, .252], [0, .26]]), brass, rotor);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + STEP / 2, arm = new T.Group();
      const rod = mesh(new T.CylinderGeometry(.0095, .013, .15, 16), brass, arm); rod.rotation.z = Math.PI / 2; rod.position.x = .115;
      mesh(new T.SphereGeometry(.024, 24, 16), brass, arm).position.x = .196;
      arm.position.y = .155; arm.rotation.y = -a; rotor.add(arm);
    }

    this.ball = mesh(new T.SphereGeometry(BALL, 32, 24), new T.MeshPhysicalMaterial({ color: 0xfaf6ec, roughness: .16, clearcoat: 1 }));

    const ground = new T.Mesh(new T.PlaneGeometry(6, 6), new T.ShadowMaterial({ opacity: .42 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.2; ground.receiveShadow = true;
    scene.add(ground);
  }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w * OVERSCAN, h * OVERSCAN);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  angle(t) { return (t * OMEGA) % TAU; }

  // elapsed : ms déjà écoulées côté hôte, pour les joueurs qui arrivent en cours de lancer.
  launch(number, seed, elapsed = 0) {
    const r = rand(seed + 1), hops = [Math.round(5 + r() * 4), 3, 1, 0];
    this.spin = { idx: WHEEL.indexOf(number), start: performance.now() / 1000 - elapsed / 1000, hops, first: hops[0] + 3 + Math.round(r()), fast: 8.6 + r() * 1.6, drop: 4.1 + r() * .5, bump: .4 + r() * .25, next: 0 };
    this.last = number;
  }

  rest(number) { this.last = number; this.spin = null; }

  ballAt(t) {
    const s = this.spin;
    if (t < LAND) {
      const u = LAND - t, end = (s.first - s.hops[0]) * STEP / HOPS[0];
      const b = (s.fast - end) / 2 / LAND;
      const rel = s.first * STEP + end * u + b * u * u;
      let r = TRACK, hop = 0;
      if (t > s.drop) {
        const k = (t - s.drop) / (LAND - s.drop);
        r = lerp(TRACK, .545, k * k * .75 + k * .25);
        const j = (k - s.bump) / .3; // choc sur un losange
        if (j > 0 && j < 1) { hop = 4 * j * (1 - j) * .05; r += 4 * j * (1 - j) * .02; }
      }
      return { rel, r, hop };
    }
    let from = s.first, t0 = LAND;
    for (let i = 0; i < HOPS.length; i++) {
      if (t < t0 + HOPS[i]) {
        const k = (t - t0) / HOPS[i], arc = 4 * k * (1 - k);
        const r = i ? POCKET + arc * .02 / i : lerp(.545, POCKET, k) + arc * .03;
        return { rel: lerp(from, s.hops[i], k) * STEP, r, hop: arc * [.1, .062, .046, .012][i] };
      }
      t0 += HOPS[i]; from = s.hops[i];
    }
    return { rel: 0, r: POCKET, hop: 0 };
  }

  frame() {
    const now = performance.now() / 1000, A = this.angle(now), s = this.spin;
    this.rotor.rotation.y = -A;
    let p = { rel: 0, r: POCKET, hop: 0 }, idx = WHEEL.indexOf(this.last), close = 0;
    if (s) {
      const t = now - s.start;
      idx = s.idx;
      p = this.ballAt(t);
      close = smooth(clamp((t - s.drop) / 2.6)) * (1 - smooth(clamp((t - SETTLED - 4) / 2)));
      const marks = [s.drop + s.bump * (LAND - s.drop), LAND, LAND + HOPS[0], LAND + HOPS[0] + HOPS[1], SETTLED - HOPS[3], SETTLED];
      while (s.next < marks.length && t > marks[s.next]) { if (t - marks[s.next] < .2) this.onSound(s.next); s.next++; }
    }
    const a = A + idx * STEP + p.rel;
    this.ball.position.set(Math.cos(a) * p.r, surface(p.r) + BALL + p.hop, Math.sin(a) * p.r);
    if (s && now - s.start < SETTLED) this.ball.rotation.set(a * 9, a * 5, 0);

    // Cadrage : tout le bol doit tenir quelle que soit la forme du conteneur.
    const fit = Math.max(1, 1.02 / this.camera.aspect), z = this.calm ? 0 : close;
    this.camera.position.set(0, lerp(3.6, 3.62, z) * fit, lerp(2.25, 1.15, z) * fit);
    this.camera.lookAt(0, -.05, lerp(.06, .03, z));
    this.renderer.render(this.scene, this.camera);
  }
}
