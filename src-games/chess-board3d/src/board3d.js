// הלוח התלת־ממדי של ממלכת הקסמים. ציור ונגיעה בלבד: החוקים, השמירה והתורות נשארים ב-games/chess/js.
// המשחק קורא לפעולות כאן (setPosition, move, remove...) ומקבל בחזרה onSquare(r, c).
//
// מציירים פריים רק כשמשהו זז (wake), כדי לא לרוקן סוללה בזמן שחושבים על מהלך.
import {
  BoxGeometry, Color, CylinderGeometry, DirectionalLight, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
  PMREMGenerator, Raycaster, Scene, ShadowMaterial, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildSet, facing, PICK, renderIcons } from './pieces.js';
import { THEMES, VIEWS } from './themes.js';

export { THEMES, VIEWS };

const Q = 2.3; // רוחב משבצת
const X = (c) => (c - 3.5) * Q;
const Z = (r) => (r - 3.5) * Q;
const HOP_MS = 480;
const FALL_MS = 600;
const LIFT = 0.28;
const DRAG_PX = 8;
const SLOW_FRAME_MS = 30;
const smooth = (t) => t * t * (3 - 2 * t);

export async function createBoard({ host, base, version = 1, onSquare, onLost, insets, calm = false }) {
  const file = (name) => `${base}${name}?v=${version}`;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true }); // זורק אם אין WebGL, והמשחק נשאר על הלוח השטוח
  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(file('set.glb'));
  } catch (err) {
    renderer.dispose();
    throw err;
  }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  /* ---------- במה, אור ולוח ---------- */
  const scene = new Scene();
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;
  scene.add(new HemisphereLight('#fff6ec', '#a89bc4', 0.8));
  const sun = new DirectionalLight('#fff0da', 1.45);
  sun.position.set(-10, 22, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 });
  scene.add(sun);
  const camera = new PerspectiveCamera(28, 1, 1, 200);

  const std = (options) => new MeshStandardMaterial({ roughness: 0.45, ...options });
  const slab = (size, height, y, material) => {
    const mesh = new Mesh(new BoxGeometry(size, height, size), material);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const frame = std({});
  slab(8 * Q + 0.9, 0.6, -0.42, frame).castShadow = true;
  slab(8 * Q + 0.26, 0.1, -0.1, std({ color: '#e3a93a', metalness: 0.7, roughness: 0.3 }));
  const tiles = new InstancedMesh(new BoxGeometry(Q - 0.04, 0.2, Q - 0.04), std({}), 64);
  tiles.receiveShadow = true;
  for (let i = 0; i < 64; i++) tiles.setMatrixAt(i, new Matrix4().makeTranslation(X(i % 8), -0.1, Z(i >> 3)));
  scene.add(tiles);
  const ground = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new ShadowMaterial({ color: '#1b1233', opacity: 0.3 }));
  ground.position.y = -0.73;
  ground.receiveShadow = true;
  scene.add(ground);

  const set = buildSet(gltf.scene, scene);
  const icons = renderIcons(renderer, scene.environment, set.parts);
  const maxRatio = Math.min(devicePixelRatio || 1, 2);
  let ratio = maxRatio;
  renderer.setPixelRatio(ratio);

  // הרקע: אותה תמונה פעמיים, האופק צמוד למעלה והפינות למטה, וביניהם צבע הקרקע שלה
  const skyTop = document.createElement('div');
  const skyBottom = document.createElement('div');
  skyTop.className = 'stage3d-sky top';
  skyBottom.className = 'stage3d-sky bottom';
  host.replaceChildren(skyTop, skyBottom, renderer.domElement);
  function backdrop(w, h) {
    const bw = w * (w < h ? 1.12 : 1);
    const bh = w > h ? Math.max(bw * 0.75, h * 0.9) : bw;
    const fade = (dir, a, b) => `linear-gradient(to ${dir}, #000 ${bh * a}px, transparent ${bh * b}px)`;
    for (const [node, mask] of [[skyTop, fade('bottom', 0.48, 0.62)], [skyBottom, fade('top', 0.33, 0.45)]]) {
      node.style.backgroundSize = `${bw}px ${bh}px`;
      node.style.webkitMaskImage = mask;
      node.style.maskImage = mask;
    }
  }

  /* ---------- סימנים ---------- */
  // מצוירים מעל הכול, כדי שכלי גבוה לא יסתיר לאן מותר ללכת
  const overlay = (color, opacity) => new MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false });
  const hoop = new TorusGeometry(0.98, 0.09, 8, 36).rotateX(Math.PI / 2);
  const flat = new BoxGeometry(Q - 0.1, 0.01, Q - 0.1);
  const many = (geometry, material) => {
    const mesh = new InstancedMesh(geometry, material, 64);
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return (squares) => {
      mesh.count = squares.length;
      squares.forEach((s, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(X(s.c), 0.06, Z(s.r))));
      mesh.instanceMatrix.needsUpdate = true;
    };
  };
  const one = (geometry, material, y, order = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.y = y;
    mesh.renderOrder = order;
    mesh.visible = false;
    scene.add(mesh);
    return (square) => {
      mesh.visible = Boolean(square);
      if (square) mesh.position.set(X(square.c), y, Z(square.r));
    };
  };
  const tint = (color, opacity) => new MeshBasicMaterial({ color, transparent: true, opacity });
  const showDots = many(new CylinderGeometry(0.34, 0.34, 0.02, 24), overlay('#2fc47e', 0.9));
  const showHits = many(hoop, overlay('#ff4f6d', 0.95));
  const showRing = one(hoop, overlay('#2fc47e', 1), 0.06, 5);
  const showFocus = one(new TorusGeometry(1.12, 0.06, 8, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).scale(1.35, 1, 1.35), overlay('#1b1233', 1), 0.07, 6);
  const showCheck = one(flat, tint('#ff2f4f', 0.75), 0.016);
  const showLast = [0, 1].map(() => one(flat, tint('#ffd257', 0.45), 0.012));

  /* ---------- כלים ותנועה ---------- */
  let pieces = [];
  let falling = []; // נתפסו עכשיו, ועפים כשהכלי התוקף נוחת
  let selected = null;
  let targets = [];
  const moves = new Set();
  const at = (r, c) => pieces.find((p) => p.r === r && p.c === c);

  function dress(p, type) {
    p.type = type;
    p.obj.geometry = PICK[type];
    p.obj.rotation.set(0, facing(type, p.color), 0);
  }
  function add(r, c, type, color) {
    const p = { r, c, color, obj: new Mesh() };
    dress(p, type);
    p.obj.position.set(X(c), 0, Z(r));
    pieces.push(p);
  }
  // step מקבל 0..1; done רץ פעם אחת, גם אם התנועה נקטעה באמצע
  function animate(piece, ms, step, done) {
    const move = { piece, ms: calm ? 1 : ms, step, done, start: 0 };
    moves.add(move);
    wake();
    return move;
  }
  function settle(piece) {
    // done של נחיתה מוסיף מעיכה קטנה, ולכן ממשיכים עד שלא נשאר כלום
    for (let m; (m = [...moves].find((x) => x.piece === piece));) { moves.delete(m); m.step(1); m.done?.(); }
  }
  function tumble(foe, dir) {
    const from = foe.obj.position.clone();
    const stood = foe.obj.quaternion.clone();
    const axis = new Vector3(dir.z, 0, -dir.x);
    animate(foe, FALL_MS, (t) => {
      foe.obj.position.copy(from).addScaledVector(dir, 1.6 * t);
      foe.obj.position.y = Math.sin(t * Math.PI) * 1.6;
      foe.obj.quaternion.setFromAxisAngle(axis, 1.7 * t).multiply(stood);
      foe.obj.scale.setScalar(t < 0.5 ? 1 : Math.max(0.001, 2 - 2 * t));
    }, () => { falling = falling.filter((f) => f !== foe); });
  }
  function move(from, to) {
    const p = at(from.r, from.c);
    if (!p) return;
    settle(p);
    p.r = to.r;
    p.c = to.c;
    showLast[0](from);
    showLast[1](to);
    const a = p.obj.position.clone();
    const b = new Vector3(X(to.c), 0, Z(to.r));
    const dir = b.clone().sub(a).setY(0).normalize();
    let foes = falling.filter((f) => !f.hit);
    foes.forEach((f) => { f.hit = true; });
    const strike = () => { foes.forEach((f) => tumble(f, dir)); foes = []; };
    animate(p, HOP_MS, (t) => {
      p.obj.position.lerpVectors(a, b, smooth(t));
      p.obj.position.y = a.y * (1 - t) + Math.sin(t * Math.PI) * 3;
      if (t > 0.7) strike();
    }, () => {
      p.obj.position.copy(b);
      if (p.promo) { dress(p, p.promo); p.promo = null; }
      animate(p, 200, (t) => {
        const s = Math.sin(t * Math.PI) * 0.1;
        p.obj.scale.set(1 + s, 1 - s, 1 + s);
      });
    }).hop = true;
  }
  function lift(p, y) {
    if (!p) return;
    const running = [...moves].filter((m) => m.piece === p);
    if (running.some((m) => m.hop)) return; // הנחיתה מחזירה אותו לגובה הלוח
    running.filter((m) => m.lift).forEach((m) => moves.delete(m));
    const from = p.obj.position.y;
    if (from !== y) animate(p, 140, (t) => { p.obj.position.y = from + (y - from) * smooth(t); }).lift = true;
  }

  /* ---------- מצלמה ---------- */
  const E = 4 * Q + 0.4;
  const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [new Vector3(x * E, -0.4, z * E), new Vector3(x * (E - 1), 3.4, z * (E - 1))]));
  const probe = new Vector3();
  let view = VIEWS[0];
  let yaw = 0;
  let pitch = view.pitch;
  let zoom = 1;
  let size = { w: 0, h: 0 };
  let fitKey = '';
  let fitD = 60;
  let shift = 0;
  function aim(d) {
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(0, 0.4, 0);
    camera.updateMatrixWorld();
  }
  // המרחק הקטן ביותר שבו הלוח והכלים נכנסים לשטח שהכפתורים משאירים פנוי, ומרכוז בתוכו
  function fit() {
    const { w, h } = size;
    const { top = 0, bottom = 0, side = 0 } = insets?.() || {};
    const key = [yaw, pitch, w, h, top, bottom, side].join();
    if (key !== fitKey) {
      fitKey = key;
      camera.clearViewOffset();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const maxX = 1 - (2 * side) / w;
      const room = (2 * (h - top - bottom)) / h;
      let lo = 15;
      let hi = 200;
      let low = 0;
      let high = 0;
      const fits = (d) => {
        aim(d);
        low = 9;
        high = -9;
        let x = 0;
        for (const corner of CORNERS) {
          probe.copy(corner).project(camera);
          x = Math.max(x, Math.abs(probe.x));
          low = Math.min(low, probe.y);
          high = Math.max(high, probe.y);
        }
        return x <= maxX && high - low <= room;
      };
      for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2; if (fits(d)) hi = d; else lo = d; }
      fits(hi);
      fitD = hi;
      const wanted = (bottom - top) / h; // מרכז השטח הפנוי, ביחידות מסך -1..1
      shift = ((wanted - (low + high) / 2) * h) / 2;
    }
    camera.setViewOffset(w, h, 0, shift, w, h);
    aim(fitD / zoom);
  }

  /* ---------- לולאת ציור לפי צורך ---------- */
  let ticket = 0;
  let before = 0;
  const pace = [];
  function wake() { if (!ticket) ticket = requestAnimationFrame(render); }
  function render(now) {
    ticket = 0;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return; // המסך מוסתר. ResizeObserver יעיר כשיחזור
    if (w !== size.w || h !== size.h) {
      size = { w, h };
      renderer.setSize(w, h);
      backdrop(w, h);
    }
    for (const m of [...moves]) {
      if (!moves.has(m)) continue;
      m.start ||= now;
      const t = Math.min(1, (now - m.start) / m.ms);
      m.step(t);
      if (t >= 1) { moves.delete(m); m.done?.(); }
    }
    fit();
    set.draw([...pieces, ...falling]);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    if (moves.size) wake();
    // מכשיר חלש: פחות פיקסלים, לא פחות משחק
    if (before && now - before < 250) pace.push(now - before);
    before = moves.size ? now : 0;
    if (pace.length >= 40) {
      const typical = pace.sort((a, b) => a - b)[20];
      pace.length = 0;
      if (typical > SLOW_FRAME_MS && ratio > 1) {
        ratio = Math.max(1, ratio - 0.5);
        renderer.setPixelRatio(ratio);
        size = { w: 0, h: 0 };
        wake();
      }
    }
  }
  const watcher = new ResizeObserver(wake);
  watcher.observe(host);

  /* ---------- נגיעה, סיבוב וזום ---------- */
  const ray = new Raycaster();
  const floor = new Plane(new Vector3(0, 1, 0), 0);
  function squareAt(clientX, clientY) {
    const box = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    const v = ray.ray.intersectPlane(floor, new Vector3());
    const c = v ? Math.round(v.x / Q + 3.5) : -1;
    const r = v ? Math.round(v.z / Q + 3.5) : -1;
    const spot = r >= 0 && r < 8 && c >= 0 && c < 8 ? { r, c } : null;
    const allowed = (s) => s && targets.some((t) => t.r === s.r && t.c === s.c);
    const hit = ray.intersectObjects(pieces.map((p) => p.obj), false)[0];
    const p = hit && pieces.find((q) => q.obj === hit.object);
    const other = p && p !== selected && !allowed(p);
    // הסימן נראה דרך כלים, אז הוא קודם להם. אבל נגיעה בראש של כלי אחר שלי צריכה לבחור אותו, אלא אם נגעו בנקודה עצמה
    if (allowed(spot) && Math.hypot(v.x - X(c), v.z - Z(r)) < (other ? 0.34 : 0.62)) return spot;
    if (p && allowed(p)) return { r: p.r, c: p.c };
    if (allowed(spot) && !other) return spot;
    return p ? { r: p.r, c: p.c } : spot;
  }
  const fingers = new Map();
  let dragged = false;
  let gap = 0;
  const setZoom = (z) => { zoom = Math.min(2.5, Math.max(1, z)); wake(); };
  host.addEventListener('pointerdown', (e) => {
    if (!fingers.size) dragged = false;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    host.setPointerCapture(e.pointerId);
    if (fingers.size === 2) { dragged = true; gap = 0; }
  });
  host.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (Math.hypot(e.clientX - f.sx, e.clientY - f.sy) > DRAG_PX) dragged = true;
    if (fingers.size === 1 && dragged) {
      yaw -= (e.clientX - f.x) * 0.006;
      pitch = Math.min(1.5, Math.max(0.35, pitch + (e.clientY - f.y) * 0.004));
      wake();
    }
    f.x = e.clientX;
    f.y = e.clientY;
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gap) setZoom((zoom * d) / gap);
      gap = d;
    }
  });
  host.addEventListener('pointerup', (e) => {
    if (!fingers.delete(e.pointerId) || dragged) return;
    const s = squareAt(e.clientX, e.clientY);
    if (s) onSquare(s.r, s.c);
  });
  host.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
  host.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9)); }, { passive: false });
  renderer.domElement.addEventListener('webglcontextlost', () => onLost?.());

  /* ---------- מה שהמשחק מפעיל ---------- */
  const api = {
    icons,
    setPosition(board) {
      moves.clear();
      falling = [];
      pieces = [];
      selected = null;
      showLast.forEach((show) => show(null));
      board.forEach((row, r) => row.forEach((q, c) => { if (q) add(r, c, q.type, q.color); }));
      wake();
    },
    move,
    remove(r, c) {
      const p = at(r, c);
      if (!p) return;
      settle(p);
      pieces = pieces.filter((q) => q !== p);
      falling.push(p);
      wake();
    },
    promote(r, c, type) {
      const p = at(r, c);
      if (!p) return;
      if ([...moves].some((m) => m.piece === p)) p.promo = type; // מתחלף כשהוא נוחת
      else dress(p, type);
      wake();
    },
    highlight(square, list) {
      const next = square ? at(square.r, square.c) : null;
      if (next !== selected) { lift(selected, 0); lift(next, LIFT); selected = next; }
      targets = list;
      showRing(square);
      showDots(list.filter((t) => !t.capture));
      showHits(list.filter((t) => t.capture));
      wake();
    },
    check(square) { showCheck(square); wake(); },
    focus(square) { showFocus(square); wake(); },
    setTheme(id) {
      const theme = THEMES.find((t) => t.id === id) || THEMES[0];
      frame.color.set(theme.frame);
      sun.color.set(theme.light);
      sun.intensity = theme.sun;
      for (let i = 0; i < 64; i++) tiles.setColorAt(i, new Color(theme.tiles[((i >> 3) + i) % 2]));
      tiles.instanceColor.needsUpdate = true;
      host.style.backgroundColor = theme.ground;
      for (const node of [skyTop, skyBottom]) node.style.backgroundImage = `url("${api.image(theme.id)}")`;
      wake();
      return theme.id;
    },
    setView(id) {
      view = VIEWS.find((v) => v.id === id) || VIEWS[0];
      yaw = 0;
      zoom = 1;
      pitch = view.pitch;
      wake();
      return view.id;
    },
    image: (id) => file(`bg/${id}.webp`),
    refresh() { fitKey = ''; wake(); },
    dispose() {
      cancelAnimationFrame(ticket);
      ticket = -1; // wake לא יתחיל עוד פריים
      watcher.disconnect();
      renderer.dispose();
      host.replaceChildren();
    },
    // לבדיקות בלבד (scripts/smoke.mjs)
    inspect: () => ({
      busy: moves.size > 0,
      pieces: pieces.map(({ r, c, type, color, obj }) => ({ r, c, type, color, x: obj.position.x, y: obj.position.y, z: obj.position.z })),
      falling: falling.length,
      calls: renderer.info.render.calls,
      frame: renderer.info.render.frame,
      ratio,
    }),
    screen(r, c, h = 0) {
      const v = new Vector3(X(c), h, Z(r)).project(camera);
      const box = renderer.domElement.getBoundingClientRect();
      return [box.left + ((v.x + 1) / 2) * box.width, box.top + ((1 - v.y) / 2) * box.height];
    },
  };
  host.board3d = api;
  return api;
}
