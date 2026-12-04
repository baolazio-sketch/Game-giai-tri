import { PLAYER_R } from '../config.js';

export function createChibiRig(charDef, side) {
  const THREE = window.THREE;
  const pal = charDef.palette;
  const traits = charDef.traits || {};

  const root = new THREE.Group();
  root.scale.setScalar(1.20);
  const model = new THREE.Group();
  root.add(model);

  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.42, metalness: 0.06 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: pal.belly, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.45 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: pal.cheek, roughness: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: pal.eye, roughness: 0.2 });
  const accMat = new THREE.MeshStandardMaterial({ color: pal.accessory, roughness: 0.38, metalness: 0.12 });
  const acc2Mat = new THREE.MeshStandardMaterial({ color: pal.accessory2, roughness: 0.38 });

  const torso = new THREE.Group();
  model.add(torso);

  // Main cute chibi body matching PLAYER_R = 0.72 footprint
  const bodySphere = new THREE.Mesh(new THREE.SphereGeometry(PLAYER_R * 0.92, 26, 22), bodyMat);
  bodySphere.scale.set(1.0, 1.04, 0.94);
  bodySphere.castShadow = true;
  bodySphere.receiveShadow = true;
  torso.add(bodySphere);

  // Belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(PLAYER_R * 0.64, 18, 16), bellyMat);
  belly.scale.set(0.88, 0.78, 0.42);
  belly.position.set(0, -0.14, PLAYER_R * 0.62);
  torso.add(belly);

  // Body props (shell, cat_bell, stego_plates, spots, wings)
  const facingX = side === -1 ? 1 : -1;

  if (traits.bodyProp === 'shell') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(PLAYER_R * 0.82, 18, 14), accMat);
    shell.scale.set(0.82, 0.92, 0.55);
    shell.position.set(-facingX * 0.14, -0.02, -PLAYER_R * 0.48);
    shell.castShadow = true;
    torso.add(shell);
  } else if (traits.bodyProp === 'cat_bell') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(PLAYER_R * 0.58, 0.06, 8, 22), acc2Mat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.16, 0.08);
    torso.add(collar);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), accMat);
    bell.position.set(facingX * 0.08, -0.24, PLAYER_R * 0.66);
    torso.add(bell);
  } else if (traits.bodyProp === 'stego_plates') {
    [-0.18, 0.06, 0.30].forEach((py, idx) => {
      const plate = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), idx % 2 === 0 ? accMat : acc2Mat);
      plate.position.set(-facingX * 0.38, py, -0.25);
      plate.rotation.z = facingX * 0.85;
      torso.add(plate);
    });
  } else if (traits.bodyProp === 'spots') {
    [[-0.3, 0.1, 0.45], [0.28, -0.1, 0.46], [-0.15, -0.25, 0.52]].forEach(([sx, sy, sz]) => {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), accMat);
      spot.scale.set(1, 1, 0.35);
      spot.position.set(sx, sy, sz);
      torso.add(spot);
    });
  }

  let leftWing = null;
  let rightWing = null;
  if (traits.wings) {
    const wingGeo = new THREE.BoxGeometry(0.62, 0.08, 0.36);
    leftWing = new THREE.Mesh(wingGeo, accMat);
    leftWing.position.set(-0.68, 0.14, -0.15);
    leftWing.rotation.z = 0.45;
    torso.add(leftWing);

    rightWing = new THREE.Mesh(wingGeo, accMat);
    rightWing.position.set(0.68, 0.14, -0.15);
    rightWing.rotation.z = -0.45;
    torso.add(rightWing);
  }

  // Head Group (eyes, cheeks, mouth, ears, headProps)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.14, 0);
  torso.add(headGroup);

  const face = new THREE.Group();
  face.position.set(facingX * 0.18, 0.02, PLAYER_R * 0.78);
  headGroup.add(face);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), eyeMat);
  leftEye.position.set(-0.19, 0.08, 0);
  face.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), eyeMat);
  rightEye.position.set(0.19, 0.08, 0);
  face.add(rightEye);

  [-0.31, 0.31].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), cheekMat);
    cheek.scale.set(1.2, 0.78, 0.45);
    cheek.position.set(cx, -0.07, -0.03);
    face.add(cheek);
  });

  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 6, 12, Math.PI), eyeMat);
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.06, 0.04);
  face.add(mouth);

  // Ears
  if (traits.ears === 'pointy_tip' || traits.ears === 'fox_ears' || traits.ears === 'cat') {
    [-1, 1].forEach((dir) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.55, 12), bodyMat);
      ear.position.set(dir * 0.38, PLAYER_R * 0.78, 0);
      ear.rotation.z = -dir * 0.42;
      ear.castShadow = true;
      headGroup.add(ear);
      if (traits.ears === 'pointy_tip') {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.22, 12), accentMat);
        tip.position.set(0, 0.19, 0);
        ear.add(tip);
      }
    });
  } else if (traits.ears === 'round') {
    [-1, 1].forEach((dir) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 12), bodyMat);
      ear.position.set(dir * 0.46, PLAYER_R * 0.62, 0);
      ear.castShadow = true;
      headGroup.add(ear);
    });
  } else if (traits.ears === 'dragon_horn') {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 12), acc2Mat);
    horn.position.set(0, PLAYER_R * 0.85, 0.08);
    headGroup.add(horn);
  } else if (traits.ears === 'spikes') {
    [-0.28, 0, 0.28].forEach((sx, idx) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 8), idx === 1 ? accMat : bodyMat);
      sp.position.set(sx, PLAYER_R * 0.78, -0.05);
      sp.rotation.z = -sx * 0.9;
      headGroup.add(sp);
    });
  }

  // Head props
  if (traits.headProp === 'leaf_bulb') {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), accMat);
    leaf.scale.set(1.35, 0.32, 0.78);
    leaf.position.set(0, PLAYER_R * 0.88, 0);
    leaf.rotation.z = 0.28;
    headGroup.add(leaf);
  } else if (traits.headProp === 'curl') {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 16), accMat);
    curl.position.set(0, PLAYER_R * 0.82, 0.08);
    headGroup.add(curl);
  } else if (traits.headProp === 'crystal') {
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), acc2Mat);
    crys.position.set(0, PLAYER_R * 0.86, 0.08);
    headGroup.add(crys);
  } else if (traits.headProp === 'ribbon') {
    [-0.14, 0.14].forEach((rx) => {
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 8), accMat);
      bow.position.set(rx + 0.14, PLAYER_R * 0.78, 0.15);
      bow.rotation.z = rx < 0 ? -Math.PI / 2 : Math.PI / 2;
      headGroup.add(bow);
    });
  } else if (traits.headProp === 'glasses') {
    [-0.19, 0.19].forEach((gx) => {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.024, 8, 18), accMat);
      lens.position.set(gx, 0.08, 0.06);
      face.add(lens);
    });
  } else if (traits.headProp === 'pigtails') {
    [-1, 1].forEach((dir) => {
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 12), accentMat);
      tail.scale.set(0.8, 1.35, 0.8);
      tail.position.set(dir * 0.62, 0.25, -0.08);
      headGroup.add(tail);
    });
  } else if (traits.headProp === 'headband') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(PLAYER_R * 0.84, 0.07, 8, 26), accMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.24, 0);
    headGroup.add(band);
  } else if (traits.headProp === 'quiff') {
    const quiff = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 10), accMat);
    quiff.position.set(facingX * 0.18, PLAYER_R * 0.8, 0.15);
    quiff.rotation.z = -facingX * 0.55;
    headGroup.add(quiff);
  } else if (traits.headProp === 'trex_fangs') {
    [-0.14, 0.14].forEach((fx) => {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 8), accMat);
      fang.rotation.x = Math.PI;
      fang.position.set(fx, -0.14, 0.08);
      face.add(fang);
    });
  } else if (traits.headProp === 'tri_horns') {
    [-0.22, 0, 0.22].forEach((hx, idx) => {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.09, idx === 1 ? 0.38 : 0.30, 10), accMat);
      h.position.set(hx, PLAYER_R * 0.76, 0.22);
      h.rotation.x = 0.55;
      headGroup.add(h);
    });
  } else if (traits.headProp === 'crest' || traits.headProp === 'bronto_crest' || traits.headProp === 'plume') {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.50, 10), accMat);
    crest.position.set(-facingX * 0.22, PLAYER_R * 0.78, -0.05);
    crest.rotation.z = facingX * 0.6;
    headGroup.add(crest);
  } else if (traits.headProp === 'horn_side') {
    [-1, 1].forEach((dir) => {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.32, 8), acc2Mat);
      h.position.set(dir * 0.45, PLAYER_R * 0.62, 0);
      h.rotation.z = -dir * 0.85;
      headGroup.add(h);
    });
  }

  // Arms
  const armGeo = new THREE.SphereGeometry(0.17, 10, 10);
  const leftArm = new THREE.Mesh(armGeo, bodyMat);
  leftArm.scale.set(0.85, 1.2, 0.85);
  leftArm.position.set(-0.62, -0.04, 0.12);
  leftArm.castShadow = true;
  torso.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, bodyMat);
  rightArm.scale.set(0.85, 1.2, 0.85);
  rightArm.position.set(0.62, -0.04, 0.12);
  rightArm.castShadow = true;
  torso.add(rightArm);

  // Feet
  const footGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const leftFoot = new THREE.Mesh(footGeo, accentMat);
  leftFoot.scale.set(1.15, 0.68, 1.3);
  leftFoot.position.set(-0.26, -PLAYER_R + 0.12, 0.12);
  leftFoot.castShadow = true;
  model.add(leftFoot);

  const rightFoot = new THREE.Mesh(footGeo, accentMat);
  rightFoot.scale.set(1.15, 0.68, 1.3);
  rightFoot.position.set(0.26, -PLAYER_R + 0.12, 0.12);
  rightFoot.castShadow = true;
  model.add(rightFoot);

  // Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-facingX * 0.48, -0.18, -0.35);
  torso.add(tailGroup);
  if (traits.tail && traits.tail !== 'none') {
    const tailColor = traits.tail === 'lightning' || traits.tail === 'flame' ? acc2Mat : accentMat;
    const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 8), tailColor);
    tailMesh.rotation.z = facingX * 0.9;
    tailMesh.position.set(-facingX * 0.18, 0.12, 0);
    tailGroup.add(tailMesh);
    if (traits.tail === 'club' || traits.tail === 'ball_tip') {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), acc2Mat);
      tip.position.set(-facingX * 0.34, 0.20, 0);
      tailGroup.add(tip);
    }
  }

  // Combo Aura Ring
  const comboAura = new THREE.Mesh(
    new THREE.TorusGeometry(PLAYER_R * 1.18, 0.065, 10, 28),
    new THREE.MeshBasicMaterial({ color: charDef.combo.colorPrimary, transparent: true, opacity: 0, depthWrite: false })
  );
  comboAura.rotation.x = Math.PI / 2;
  model.add(comboAura);

  root.userData = {
    model,
    torso,
    headGroup,
    leftEye,
    rightEye,
    mouth,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    leftWing,
    rightWing,
    tailGroup,
    comboAura,
    side,
    animTime: Math.random() * 6,
    scaleX: 1,
    scaleY: 1,
    rotZ: 0,
    prevAnimState: 'idle'
  };

  return root;
}

/**
 * Updates purely visual animations across all 8 required states:
 * 'idle' | 'move' | 'jump' | 'fall_land' | 'hit' | 'lose' | 'win' | 'combo'
 * Never mutates physics coordinates or hitboxes.
 */
export function updateChibiRig(rig, info, dt) {
  const u = rig.userData;
  if (dt > 0) u.animTime += dt;
  const t = u.animTime;
  const animState = info.animState || 'idle';

  let targetSX = 1;
  let targetSY = 1;
  let targetRotZ = 0;
  let torsoY = 0;
  let headPitch = 0;
  let armL = 0;
  let armR = 0;
  let footL = 0;
  let footR = 0;
  let eyeScaleY = 1;

  if (animState === 'idle') {
    torsoY = Math.sin(t * 3.4) * 0.035;
    targetSX = 1 + Math.sin(t * 3.4 + 1.5) * 0.025;
    targetSY = 1 - Math.sin(t * 3.4 + 1.5) * 0.025;
    armL = Math.sin(t * 3.4) * 0.05;
    armR = -Math.sin(t * 3.4) * 0.05;
  } else if (animState === 'move') {
    const stride = Math.sin(t * 16);
    torsoY = Math.abs(stride) * 0.06;
    targetRotZ = -(info.vx / 8.4) * 0.18;
    footL = stride * 0.22;
    footR = -stride * 0.22;
    armL = -stride * 0.20;
    armR = stride * 0.20;
  } else if (animState === 'jump') {
    targetSX = 0.82;
    targetSY = 1.24;
    targetRotZ = -(info.vx / 8.4) * 0.12;
    armL = 0.28;
    armR = 0.28;
    footL = -0.10;
    footR = -0.10;
  } else if (animState === 'fall_land') {
    if (!info.onGround) {
      targetSX = 0.90;
      targetSY = 1.12;
      armL = 0.16;
      armR = 0.16;
    } else {
      targetSX = 1.28;
      targetSY = 0.74;
      torsoY = -0.08;
      footL = 0.06;
      footR = 0.06;
    }
  } else if (animState === 'hit') {
    targetSX = 1.22;
    targetSY = 0.84;
    targetRotZ = (info.side === -1 ? -0.22 : 0.22);
    armL = 0.34;
    armR = 0.34;
    eyeScaleY = 1.2;
  } else if (animState === 'lose') {
    targetSX = 1.08;
    targetSY = 0.86;
    torsoY = -0.09;
    headPitch = 0.32;
    armL = -0.20;
    armR = -0.20;
    eyeScaleY = 0.35;
  } else if (animState === 'win') {
    const hop = Math.abs(Math.sin(t * 6.8));
    torsoY = hop * 0.24;
    targetSX = 1 - hop * 0.08;
    targetSY = 1 + hop * 0.12;
    armL = 0.25 + hop * 0.18;
    armR = 0.25 + hop * 0.18;
    eyeScaleY = 0.55;
  } else if (animState === 'combo') {
    targetSX = 1.18;
    targetSY = 0.88;
    targetRotZ = info.side === -1 ? -0.25 : 0.25;
    torsoY = Math.sin(t * 18) * 0.04;
    armL = 0.40;
    armR = 0.40;
    eyeScaleY = 1.25;
  }

  if (info.diving) {
    targetRotZ = -(info.diveDir || 1) * 0.52;
    targetSX = 1.24;
    targetSY = 0.80;
  }

  const blend = dt > 0 ? Math.min(1, dt * 15) : 0;
  u.scaleX += (targetSX - u.scaleX) * blend;
  u.scaleY += (targetSY - u.scaleY) * blend;
  u.rotZ += (targetRotZ - u.rotZ) * blend;

  u.model.scale.set(u.scaleX, u.scaleY, u.scaleX);
  u.model.rotation.z = u.rotZ;
  u.torso.position.y = torsoY;
  u.headGroup.rotation.x = headPitch;

  u.leftArm.position.y = -0.04 + armL;
  u.rightArm.position.y = -0.04 + armR;
  u.leftFoot.position.z = 0.12 + footL;
  u.rightFoot.position.z = 0.12 + footR;

  u.leftEye.scale.y = eyeScaleY;
  u.rightEye.scale.y = eyeScaleY;

  if (u.leftWing && u.rightWing) {
    const flap = Math.sin(t * (info.onGround ? 5 : 16)) * 0.28;
    u.leftWing.rotation.z = 0.45 + flap;
    u.rightWing.rotation.z = -0.45 - flap;
  }

  u.tailGroup.rotation.y = Math.sin(t * 7.5) * 0.28;

  const auraVisible = info.comboCharged || info.comboFlash > 0;
  u.comboAura.material.opacity = info.comboFlash > 0 ? 0.92 : (info.comboCharged ? 0.45 + Math.sin(t * 10) * 0.2 : 0);
  if (auraVisible) {
    u.comboAura.rotation.z = t * 4.5;
    u.comboAura.scale.setScalar(info.comboFlash > 0 ? 1.25 : 1.0);
  }
}

export function disposeChibiRig(rig) {
  if (!rig) return;
  const geometries = new Set();
  const materials = new Set();
  rig.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
      else materials.add(obj.material);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}
