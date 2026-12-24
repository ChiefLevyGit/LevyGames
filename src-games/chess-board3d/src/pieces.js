// ששת הכלים: InstancedMesh אחד לכל תפקיד-חומר בכל סוג כלי, כך שלוח מלא הוא כ-35 קריאות ציור
import {
  BackSide, Color, DirectionalLight, HemisphereLight, InstancedMesh, LatheGeometry, Mesh,
  MeshBasicMaterial, PerspectiveCamera, Scene, Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SIDES } from './themes.js';

const MAX = 32;
const OUTLINE = 0.04;
const HEIGHT = { k: 3.3, q: 2.8, b: 2.7, n: 2.6, r: 2, p: 1.8 };
// גוף פשוט לנגיעה, בקו המתאר של הכלי [רדיוס, גובה]. צר למעלה, אחרת המלך "בולע" נגיעות בחייל שמאחוריו
const PROFILE = {
  k: [[0.85, 0], [0.62, 0.5], [0.42, 1.2], [0.6, 1.9], [0.58, 2.5], [0.28, 2.6], [0.28, 3.3], [0, 3.3]],
  q: [[0.85, 0], [0.62, 0.5], [0.42, 1.2], [0.72, 2], [0.72, 2.5], [0.2, 2.8], [0, 2.8]],
  b: [[0.82, 0], [0.6, 0.5], [0.4, 1.2], [0.55, 1.7], [0.45, 2.2], [0.15, 2.7], [0, 2.7]],
  n: [[0.85, 0], [0.7, 0.6], [0.6, 2.2], [0.3, 2.6], [0, 2.6]],
  r: [[0.85, 0], [0.62, 0.5], [0.66, 2], [0, 2]],
  p: [[0.78, 0], [0.5, 0.6], [0.5, 1.7], [0, 1.8]],
};
export const PICK = Object.fromEntries(Object.entries(PROFILE).map(([type, line]) => [type, new LatheGeometry(line.map(([x, y]) => new Vector2(x, y)), 12)]));
const COLORS = Object.fromEntries(Object.entries(SIDES).map(([side, roles]) => [side, Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, new Color(v)]))]));

// הפרש פונה אל היריב. במודל הוא פונה שמאלה, ולכן רבע סיבוב לכל צד, פחות הטיה כדי שיראו גם פנים ולא רק עורף
const KNIGHT_TILT = 0.65;
export function facing(type, color) {
  if (type !== 'n') return 0;
  return KNIGHT_TILT + (color === 'w' ? -Math.PI / 2 : Math.PI / 2);
}

function partsOf(node) {
  node.updateWorldMatrix(true, true);
  const inverse = node.matrixWorld.clone().invert();
  const byMaterial = new Map();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const geometry = o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    if (!byMaterial.has(o.material.name)) byMaterial.set(o.material.name, { material: o.material, list: [] });
    byMaterial.get(o.material.name).list.push(geometry);
  });
  // קו מתאר כהה: אותו גוף, מנופח לאורך הנורמלים ומצויר מבפנים
  const line = new MeshBasicMaterial({ side: BackSide });
  line.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${OUTLINE};`);
  };
  const all = [...byMaterial.values()].flatMap((v) => v.list);
  return [
    { role: 'line', geometry: mergeGeometries(all), material: line },
    ...[...byMaterial].map(([role, { material, list }]) => ({ role, geometry: mergeGeometries(list), material })),
  ];
}

export function buildSet(gltfScene, scene) {
  const parts = {};
  const meshes = {};
  for (const node of [...gltfScene.children]) {
    parts[node.name] = partsOf(node);
    meshes[node.name] = parts[node.name].map(({ role, geometry, material }) => {
      const mesh = new InstancedMesh(geometry, material, MAX);
      mesh.castShadow = mesh.receiveShadow = role !== 'line';
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return { mesh, role };
    });
  }
  return {
    parts,
    // pieces: [{ type, color, obj }] - מיקום, סיבוב וגודל מ-obj
    draw(pieces) {
      const n = Object.fromEntries(Object.keys(meshes).map((type) => [type, 0]));
      for (const p of pieces) {
        p.obj.updateMatrixWorld();
        const i = n[p.type]++;
        for (const { mesh, role } of meshes[p.type]) {
          mesh.setMatrixAt(i, p.obj.matrixWorld);
          mesh.setColorAt(i, COLORS[p.color][role]);
        }
      }
      for (const type in meshes) {
        for (const { mesh } of meshes[type]) {
          mesh.count = n[type];
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }
    },
  };
}

// תמונה קטנה של כל כלי, מאותו מודל: למגש התפוסים ולבחירת ההכתרה
export function renderIcons(renderer, environment, parts, size = 128) {
  const scene = new Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.28;
  const sun = new DirectionalLight('#fff0e0', 1.45);
  sun.position.set(-4, 8, 9);
  scene.add(new HemisphereLight('#fff6ec', '#a89bc4', 0.8), sun);
  const camera = new PerspectiveCamera(20, 1, 0.1, 60);
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  const icons = {};
  for (const color of ['w', 'b']) {
    for (const type in parts) {
      const h = HEIGHT[type] + 0.3;
      const group = parts[type].map(({ role, geometry, material }) => {
        const own = material.clone();
        own.onBeforeCompile = material.onBeforeCompile;
        own.color.copy(COLORS[color][role]);
        const mesh = new Mesh(geometry, own);
        if (type === 'n') mesh.rotation.y = 0.35;
        return mesh;
      });
      scene.add(...group);
      const d = (Math.max(h, 2.2) * 0.62) / Math.tan((10 * Math.PI) / 180);
      camera.position.set(0, h * 0.5 + d * 0.22, d * 0.975);
      camera.lookAt(0, h * 0.5, 0);
      renderer.render(scene, camera);
      icons[color + type] = renderer.domElement.toDataURL('image/png');
      scene.remove(...group);
      group.forEach((m) => m.material.dispose());
    }
  }
  return icons;
}
