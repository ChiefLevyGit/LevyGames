/**
 * אפקטים פשוטים: פרץ "מטבעות" זהב בתשובה נכונה, ענן חול בטעות.
 * מאגר קבוע של רשתות - בלי הקצאות בזמן משחק.
 */
import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  gravity: number;
  spin: number;
}

const POOL = 60;

export class Fx {
  readonly root = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly gold = new THREE.MeshStandardMaterial({ color: 0xffcf3d, metalness: 0.6, roughness: 0.3, emissive: 0x6b4a00, emissiveIntensity: 0.4 });
  private readonly dust = new THREE.MeshStandardMaterial({ color: 0xe9d6b0, roughness: 1, transparent: true, opacity: 0.85 });
  private readonly mist = new THREE.MeshStandardMaterial({ color: 0x6dff9c, emissive: 0x1fbf5a, emissiveIntensity: 0.8, roughness: 1, transparent: true, opacity: 0.7 });

  constructor() {
    const coin = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14);
    for (let i = 0; i < POOL; i++) {
      const mesh = new THREE.Mesh(coin, this.gold);
      mesh.visible = false;
      this.root.add(mesh);
      this.particles.push({ mesh, vel: new THREE.Vector3(), life: 0, max: 1, gravity: 0, spin: 0 });
    }
  }

  private take(): Particle | undefined {
    return this.particles.find((p) => p.life <= 0);
  }

  coins(x: number, z: number, count = 26): void {
    for (let i = 0; i < count; i++) {
      const p = this.take();
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 2.2;
      p.mesh.material = this.gold;
      p.mesh.position.set(x, 1.3, z);
      p.mesh.scale.setScalar(1);
      p.vel.set(Math.cos(a) * r, 7 + Math.random() * 5, Math.sin(a) * r);
      p.life = p.max = 0.9 + Math.random() * 0.4;
      p.gravity = 22;
      p.spin = 8 + Math.random() * 10;
      p.mesh.visible = true;
    }
  }

  dustPuff(x: number, z: number, count = 16): void {
    for (let i = 0; i < count; i++) {
      const p = this.take();
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 1.5;
      p.mesh.material = this.dust;
      p.mesh.position.set(x + Math.cos(a) * 0.8, 0.3, z + Math.sin(a) * 0.8);
      p.mesh.scale.setScalar(1.6 + Math.random());
      p.vel.set(Math.cos(a) * r, 1.5 + Math.random() * 1.5, Math.sin(a) * r);
      p.life = p.max = 0.6 + Math.random() * 0.3;
      p.gravity = 2;
      p.spin = 2;
      p.mesh.visible = true;
    }
  }

  /** ערפל ירוק עולה מהתיבה האפורה (כמו בלוח הקונספט) */
  greenMist(x: number, z: number, count = 18): void {
    for (let i = 0; i < count; i++) {
      const p = this.take();
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      p.mesh.material = this.mist;
      p.mesh.position.set(x + Math.cos(a) * 0.5, 1.1, z + Math.sin(a) * 0.4);
      p.mesh.scale.setScalar(1.8 + Math.random() * 1.4);
      p.vel.set(Math.cos(a) * 0.9, 2.2 + Math.random() * 1.6, Math.sin(a) * 0.7);
      p.life = p.max = 0.8 + Math.random() * 0.4;
      p.gravity = -0.5;
      p.spin = 1.5;
      p.mesh.visible = true;
    }
  }

  update(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05) {
        p.mesh.position.y = 0.05;
        p.vel.multiplyScalar(0.5);
        p.vel.y = Math.abs(p.vel.y) * 0.3;
      }
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.z += p.spin * 0.7 * dt;
      const k = p.life / p.max;
      if (k < 0.3) p.mesh.scale.setScalar(Math.max(0.001, p.mesh.scale.x * (1 - dt * 6)));
      if (p.life <= 0) p.mesh.visible = false;
    }
  }
}
