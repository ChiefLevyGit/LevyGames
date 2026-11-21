import * as THREE from 'three';

export class PirateCharacter {
  public readonly root: THREE.Group;

  // Pivots for procedural limb & body animation
  private bodyPivot: THREE.Group;
  private headPivot: THREE.Group;
  private leftLegPivot: THREE.Group;
  private rightLegPivot: THREE.Group;
  private leftArmPivot: THREE.Group;
  private rightArmPivot: THREE.Group;

  private walkTime = 0;
  private currentSpeed = 0;
  private targetYaw = 0;

  /** אנימציית תגובה פרוצדורלית שגוברת על ההליכה/מנוחה לזמן קצר */
  private action: { kind: 'celebrate' | 'oops'; t: number; dur: number } | null = null;

  constructor() {
    this.root = new THREE.Group();

    // Shared toon-like matte materials
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c2a5, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x593522, roughness: 0.8 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.8 });
    const redVestMat = new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.7 });
    const darkLeatherMat = new THREE.MeshStandardMaterial({ color: 0x3b332e, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x7d7366, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.6 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x2b2623, roughness: 0.7 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      metalness: 0.6,
      roughness: 0.3,
    });
    const tealBandanaMat = new THREE.MeshStandardMaterial({ color: 0x2d8b74, roughness: 0.7 });
    const purpleSashMat = new THREE.MeshStandardMaterial({ color: 0x6e3b9e, roughness: 0.75 });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xb8c2cc,
      metalness: 0.75,
      roughness: 0.25,
    });

    // Ground contact shadow disc (helps player see exact stepping point)
    const shadowGeo = new THREE.CircleGeometry(0.45, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.01;
    this.root.add(shadowMesh);

    // Body Pivot (sits at hip height = 0.72)
    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.72;
    this.root.add(this.bodyPivot);

    // --- TORSO ---
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.56, 16), shirtMat);
    torso.position.y = 0.28;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Red Corset / Vest overlay
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.285, 0.44, 16), redVestMat);
    vest.position.y = 0.26;
    vest.castShadow = true;
    this.bodyPivot.add(vest);

    // Dark Leather Side Panels
    const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.36), darkLeatherMat);
    leftPanel.position.set(-0.2, 0.27, 0.02);
    this.bodyPivot.add(leftPanel);

    const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.36), darkLeatherMat);
    rightPanel.position.set(0.2, 0.27, 0.02);
    this.bodyPivot.add(rightPanel);

    // Colorful Waist Sash & Belt
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.14, 16), purpleSashMat);
    sash.position.y = 0.04;
    this.bodyPivot.add(sash);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.305, 0.07, 16), bootMat);
    belt.position.y = 0.05;
    this.bodyPivot.add(belt);

    // Gold Belt Buckle (Front = +Z)
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.04), goldMat);
    buckle.position.set(0, 0.05, 0.3);
    this.bodyPivot.add(buckle);

    // Cutlass Sword on Left Hip
    const swordGroup = new THREE.Group();
    swordGroup.position.set(-0.32, 0.02, -0.02);
    swordGroup.rotation.set(0.45, 0, 0.15);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 16, Math.PI), goldMat);
    guard.position.z = 0.08;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.07, 0.55), bladeMat);
    blade.position.z = -0.22;
    swordGroup.add(guard, blade);
    this.bodyPivot.add(swordGroup);

    // --- HEAD & PIRATE HAT ---
    this.headPivot = new THREE.Group();
    this.headPivot.position.y = 0.58;
    this.bodyPivot.add(this.headPivot);

    // Head Sphere
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 20), skinMat);
    head.position.y = 0.24;
    head.castShadow = true;
    this.headPivot.add(head);

    // Back Hair
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), hairMat);
    backHair.position.set(0, 0.21, -0.05);
    this.headPivot.add(backHair);

    // Eyes (+Z is forward)
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x2b1a10 });

    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), eyeWhiteMat);
    leftEye.position.set(-0.095, 0.25, 0.24);
    const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), pupilMat);
    leftPupil.position.set(-0.095, 0.25, 0.275);
    this.headPivot.add(leftEye, leftPupil);

    // Eye Patch on Right Eye
    const eyePatch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.03, 14), hatMat);
    eyePatch.rotation.x = Math.PI / 2;
    eyePatch.position.set(0.095, 0.25, 0.255);
    this.headPivot.add(eyePatch);

    // Eye Patch Strap
    const patchStrap = new THREE.Mesh(
      new THREE.TorusGeometry(0.272, 0.014, 8, 24),
      hatMat
    );
    patchStrap.rotation.set(Math.PI / 2 - 0.22, 0.25, 0);
    patchStrap.position.y = 0.26;
    this.headPivot.add(patchStrap);

    // Gold Hoop Earrings
    const leftEarring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 8, 16), goldMat);
    leftEarring.rotation.y = Math.PI / 2;
    leftEarring.position.set(-0.28, 0.17, 0);
    const rightEarring = leftEarring.clone();
    rightEarring.position.x = 0.28;
    this.headPivot.add(leftEarring, rightEarring);

    // Teal Bandana
    const bandana = new THREE.Mesh(
      new THREE.CylinderGeometry(0.278, 0.282, 0.11, 20),
      tealBandanaMat
    );
    bandana.position.y = 0.36;
    this.headPivot.add(bandana);

    // Tricorne Pirate Hat
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.44, 0);
    hatGroup.rotation.x = -0.08;

    const hatCrown = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), hatMat);
    hatCrown.scale.set(1.05, 0.75, 1.05);
    hatCrown.position.y = 0.06;

    // 3-cornered brim
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.04, 3), hatMat);
    hatBrim.rotation.y = Math.PI / 6;
    hatBrim.position.y = 0.04;
    hatBrim.castShadow = true;

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 8, 24), goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.065;

    // Skull Emblem on Front of Hat
    const skull = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xede6d6 })
    );
    skull.position.set(0, 0.12, 0.26);

    hatGroup.add(hatCrown, hatBrim, goldRim, skull);
    this.headPivot.add(hatGroup);

    // --- LIMBS ---
    this.leftLegPivot = this.createLeg(pantsMat, bootMat, goldMat);
    this.leftLegPivot.position.set(-0.13, 0, 0);
    this.bodyPivot.add(this.leftLegPivot);

    this.rightLegPivot = this.createLeg(pantsMat, bootMat, goldMat);
    this.rightLegPivot.position.set(0.13, 0, 0);
    this.bodyPivot.add(this.rightLegPivot);

    this.leftArmPivot = this.createArm(redVestMat, shirtMat, skinMat, tealBandanaMat);
    this.leftArmPivot.position.set(-0.31, 0.48, 0);
    this.bodyPivot.add(this.leftArmPivot);

    this.rightArmPivot = this.createArm(redVestMat, shirtMat, skinMat, purpleSashMat);
    this.rightArmPivot.position.set(0.31, 0.48, 0);
    this.bodyPivot.add(this.rightArmPivot);
  }

  private createLeg(
    pantsMat: THREE.Material,
    bootMat: THREE.Material,
    goldMat: THREE.Material
  ): THREE.Group {
    const pivot = new THREE.Group();

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.36, 12), pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;

    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.085, 0.32, 12), bootMat);
    bootShaft.position.y = -0.5;
    bootShaft.castShadow = true;

    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), bootMat);
    bootFoot.position.set(0, -0.67, 0.04);
    bootFoot.castShadow = true;

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), goldMat);
    buckle.position.set(0, -0.63, 0.175);

    pivot.add(thigh, bootShaft, bootFoot, buckle);
    return pivot;
  }

  private createArm(
    shoulderMat: THREE.Material,
    sleeveMat: THREE.Material,
    skinMat: THREE.Material,
    bandMat: THREE.Material
  ): THREE.Group {
    const pivot = new THREE.Group();

    const shoulderPuff = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), shoulderMat);
    shoulderPuff.position.y = -0.04;

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.18, 12), sleeveMat);
    sleeve.position.y = -0.14;

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.22, 12), skinMat);
    forearm.position.y = -0.32;
    forearm.castShadow = true;

    const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.05, 12), bandMat);
    wristband.position.y = -0.39;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), skinMat);
    hand.position.y = -0.45;

    pivot.add(shoulderPuff, sleeve, forearm, wristband, hand);
    return pivot;
  }

  /**
   * Call every frame from your game loop.
   * @param dt Delta time in seconds
   * @param velocityX Planar movement velocity X (Left / Right)
   * @param velocityZ Planar movement velocity Z (Forward / Backward)
   * @param maxSpeed Character max speed (used to normalize limb swing amplitude)
   */
  public update(dt: number, velocityX: number, velocityZ: number, maxSpeed = 5.0): void {
    const speed = Math.hypot(velocityX, velocityZ);
    const normalizedSpeed = THREE.MathUtils.clamp(speed / maxSpeed, 0, 1);

    // Smoothly blend current animation intensity
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, normalizedSpeed, Math.min(1, dt * 12));

    // Rotate character smoothly toward movement direction (Forward, Back, Left, Right, Diagonal)
    if (speed > 0.05) {
      this.targetYaw = Math.atan2(velocityX, velocityZ);
    }
    this.root.rotation.y = this.lerpAngle(
      this.root.rotation.y,
      this.targetYaw,
      Math.min(1, dt * 14)
    );

    if (this.currentSpeed > 0.02) {
      // Walking cycle
      const strideFrequency = 11.5;
      this.walkTime += dt * strideFrequency * (0.4 + 0.6 * this.currentSpeed);

      const legSwing = Math.sin(this.walkTime) * 0.65 * this.currentSpeed;
      const armSwing = Math.sin(this.walkTime) * 0.55 * this.currentSpeed;
      const bob = Math.abs(Math.sin(this.walkTime)) * 0.055 * this.currentSpeed;

      // Opposite leg and arm swing
      this.leftLegPivot.rotation.x = legSwing;
      this.rightLegPivot.rotation.x = -legSwing;

      this.leftArmPivot.rotation.x = -armSwing;
      this.rightArmPivot.rotation.x = armSwing;

      // Subtle outward arm posture
      this.leftArmPivot.rotation.z = -0.14;
      this.rightArmPivot.rotation.z = 0.14;

      // Vertical bounce & slight torso twist
      this.bodyPivot.position.y = 0.72 + bob;
      this.bodyPivot.rotation.y = Math.sin(this.walkTime) * 0.08 * this.currentSpeed;
      this.bodyPivot.rotation.x = 0.07 * this.currentSpeed; // Slight forward lean
      this.headPivot.rotation.y = -this.bodyPivot.rotation.y * 0.6; // Keep gaze steady
    } else {
      // Idle breathing & settle limbs back to neutral
      this.walkTime += dt * 2.4;
      const idleBreath = Math.sin(this.walkTime) * 0.012;

      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 10);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 10);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0, dt * 10);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, 0, dt * 10);
      this.leftArmPivot.rotation.z = -0.12 + idleBreath;
      this.rightArmPivot.rotation.z = 0.12 - idleBreath;

      this.bodyPivot.position.y = 0.72 + idleBreath;
      this.bodyPivot.rotation.y = THREE.MathUtils.lerp(this.bodyPivot.rotation.y, 0, dt * 10);
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0, dt * 10);
      // מחזירים את הראש למרכז (בלי זה הוא נשאר עקום אחרי עצירה)
      this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, 0, dt * 10);
    }
    this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, 0, dt * 10);

    this.applyAction(dt);
  }

  /** תשובה נכונה: קפיצה עם ידיים למעלה, פנים למצלמה */
  public celebrate(): void {
    this.action = { kind: 'celebrate', t: 0, dur: 0.8 };
    this.targetYaw = 0;
  }

  /** טעות: ניעור ראש עדין וידיים לצדדים. לא עצוב, לא מעניש. */
  public oops(): void {
    this.action = { kind: 'oops', t: 0, dur: 0.8 };
    this.targetYaw = 0;
  }

  /** מציב את הדמות במקום, פונה למצלמה, בלי תנועה שיורית */
  public resetPose(x: number, z: number): void {
    this.root.position.set(x, 0, z);
    this.root.rotation.y = 0;
    this.targetYaw = 0;
    this.currentSpeed = 0;
    this.action = null;
  }

  private applyAction(dt: number): void {
    const a = this.action;
    if (!a) return;
    a.t += dt;
    const p = Math.min(1, a.t / a.dur);
    const env = Math.sin(Math.PI * p); // 0 → 1 → 0

    if (a.kind === 'celebrate') {
      this.bodyPivot.position.y += env * 0.55;
      this.leftArmPivot.rotation.set(0, 0, THREE.MathUtils.lerp(-0.12, -2.6, env));
      this.rightArmPivot.rotation.set(0, 0, THREE.MathUtils.lerp(0.12, 2.6, env));
      this.leftLegPivot.rotation.x = -0.35 * env;
      this.rightLegPivot.rotation.x = 0.35 * env;
    } else {
      this.headPivot.rotation.z = Math.sin(p * Math.PI * 4) * 0.28 * (1 - p);
      this.leftArmPivot.rotation.set(0, 0, THREE.MathUtils.lerp(-0.12, -0.75, env));
      this.rightArmPivot.rotation.set(0, 0, THREE.MathUtils.lerp(0.12, 0.75, env));
    }

    if (p >= 1) this.action = null;
  }

  /**
   * Returns exact ground stepping point (x, z) for collision detection against cube bases.
   */
  public getSteppingPoint(): { x: number; z: number } {
    return {
      x: this.root.position.x,
      z: this.root.position.z,
    };
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
}