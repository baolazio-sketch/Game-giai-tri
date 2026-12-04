import { BALL_R } from '../config.js';

const MAX_PARTICLES = 240;
const MAX_RINGS = 18;
const MAX_TRAILS = 14;
const MAX_POPUPS = 6;

export function createVfxManager(scene, popupContainer) {
  const THREE = window.THREE;
  const dummy = new THREE.Object3D();
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const tmpColor = new THREE.Color();

  let qualityScale = 1.0;

  // --- Instanced Particle Pool ---
  const partGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const partMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
  partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  partMesh.frustumCulled = false;

  const particles = [];
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    partMesh.setMatrixAt(i, zeroMatrix);
    partMesh.setColorAt(i, white);
    particles.push({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      size: 1,
      life: 0,
      maxLife: 1
    });
  }
  partMesh.instanceMatrix.needsUpdate = true;
  if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  scene.add(partMesh);
  let partCursor = 0;

  function spawnParticles(x, y, z, hexColor, count, speed, upBias = 2.5, life = 0.45) {
    const actualCount = Math.max(2, Math.round(count * qualityScale));
    tmpColor.setHex(hexColor);
    for (let i = 0; i < actualCount; i++) {
      const idx = partCursor;
      partCursor = (partCursor + 1) % MAX_PARTICLES;
      const p = particles[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(ang) * spd;
      p.vy = upBias + Math.random() * spd * 0.85;
      p.vz = Math.sin(ang) * spd * 0.55;
      p.size = 0.75 + Math.random() * 0.6;
      p.life = life * (0.8 + Math.random() * 0.35);
      p.maxLife = p.life;
      partMesh.setColorAt(idx, tmpColor);
    }
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  }

  // --- Shockwave Ring Pool ---
  const ringGeo = new THREE.RingGeometry(0.28, 0.44, 28);
  const rings = [];
  let ringCursor = 0;
  for (let i = 0; i < MAX_RINGS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    rings.push({ mesh, active: false, life: 0, maxLife: 0.36, maxScale: 2.4 });
  }

  function spawnRing(x, y, z, hexColor, maxScale = 2.5, rotX = Math.PI / 2) {
    const r = rings[ringCursor];
    ringCursor = (ringCursor + 1) % MAX_RINGS;
    r.active = true;
    r.life = 0.36;
    r.maxLife = 0.36;
    r.maxScale = maxScale;
    r.mesh.visible = true;
    r.mesh.position.set(x, y, z);
    r.mesh.rotation.set(rotX, 0, 0);
    r.mesh.scale.setScalar(1);
    r.mesh.material.color.setHex(hexColor);
    r.mesh.material.opacity = 0.82;
  }

  function spawnComboBurst(x, y, colorPrimary, colorSecondary, archetype) {
    // Non-obscuring crisp radial bursts tuned per combo archetype
    const ringScale = archetype === 'power_drive' ? 3.5 : 3.0;
    spawnRing(x, y, 0.16, colorPrimary, ringScale, 0);
    spawnRing(x, y, 0.18, colorSecondary, ringScale * 0.72, 0);
    spawnParticles(x, y, 0, colorPrimary, 18, 7.0, 2.8, 0.48);
    spawnParticles(x, y, 0, colorSecondary, 12, 5.4, 2.2, 0.40);
  }

  // --- Ball Strike Trail Pool ---
  const trailGeo = new THREE.SphereGeometry(BALL_R * 0.68, 12, 12);
  const trails = [];
  let trailCursor = 0;
  for (let i = 0; i < MAX_TRAILS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(trailGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    trails.push({ mesh, active: false, life: 0, maxLife: 0.22 });
  }

  function spawnTrail(x, y, z, hexColor = 0xf97316) {
    const t = trails[trailCursor];
    trailCursor = (trailCursor + 1) % MAX_TRAILS;
    t.active = true;
    t.life = 0.20;
    t.maxLife = 0.20;
    t.mesh.visible = true;
    t.mesh.position.set(x, y, z);
    t.mesh.scale.setScalar(1);
    t.mesh.material.color.setHex(hexColor);
    t.mesh.material.opacity = 0.45;
  }

  function spawnComboTrail(x, y, z, primaryHex, secondaryHex, elementStyle = 'fire') {
    spawnTrail(x, y, z, primaryHex);
    const count = Math.max(2, Math.round((elementStyle === 'snow' ? 5 : 4) * qualityScale));
    const spread = BALL_R * 0.82;
    for (let i = 0; i < count; i++) {
      const idx = partCursor;
      partCursor = (partCursor + 1) % MAX_PARTICLES;
      const p = particles[idx];
      const useSec = i % 2 === 1;
      tmpColor.setHex(useSec ? secondaryHex : primaryHex);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + (Math.random() - 0.5) * spread;
      p.z = z + (Math.random() - 0.5) * 0.22;
      if (elementStyle === 'fire') {
        p.vx = (Math.random() - 0.5) * 1.8;
        p.vy = 2.6 + Math.random() * 3.2;
        p.vz = (Math.random() - 0.5) * 1.0;
        p.size = 1.15 + Math.random() * 0.75;
        p.life = 0.26 + Math.random() * 0.14;
      } else if (elementStyle === 'ice' || elementStyle === 'snow') {
        p.vx = (Math.random() - 0.5) * 2.2;
        p.vy = (elementStyle === 'snow' ? 0.6 : 1.4) + Math.random() * 1.4;
        p.vz = (Math.random() - 0.5) * 1.2;
        p.size = (elementStyle === 'snow' ? 0.85 : 1.05) + Math.random() * 0.55;
        p.life = 0.34 + Math.random() * 0.18;
      } else {
        p.vx = (Math.random() - 0.5) * 2.4;
        p.vy = 1.6 + Math.random() * 2.2;
        p.vz = (Math.random() - 0.5) * 1.0;
        p.size = 1.0 + Math.random() * 0.65;
        p.life = 0.28 + Math.random() * 0.14;
      }
      p.maxLife = p.life;
      partMesh.setColorAt(idx, tmpColor);
    }
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  }

  // --- Projected Screen Popups ---
  function spawnPopup(cam, worldX, worldY, text, cls = 'hit') {
    if (!popupContainer || !cam) return;
    while (popupContainer.children.length >= MAX_POPUPS) {
      popupContainer.removeChild(popupContainer.firstChild);
    }
    const v = new THREE.Vector3(worldX, worldY, 0);
    v.project(cam);
    const sx = Math.max(60, Math.min(window.innerWidth - 60, (v.x * 0.5 + 0.5) * window.innerWidth));
    const sy = Math.max(70, Math.min(window.innerHeight - 90, (-v.y * 0.5 + 0.5) * window.innerHeight));
    const el = document.createElement('div');
    el.className = 'pop ' + cls;
    el.textContent = text;
    el.style.left = sx + 'px';
    el.style.top = sy + 'px';
    popupContainer.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 980);
  }

  function update(dt) {
    let partDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      partDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        partMesh.setMatrixAt(i, zeroMatrix);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.06, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.setScalar(p.size * ratio);
      dummy.updateMatrix();
      partMesh.setMatrixAt(i, dummy.matrix);
    }
    if (partDirty) partMesh.instanceMatrix.needsUpdate = true;

    for (const r of rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + prog * (r.maxScale - 1));
      r.mesh.material.opacity = (1 - prog) * 0.82;
    }

    for (const t of trails) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
        continue;
      }
      const ratio = t.life / t.maxLife;
      t.mesh.scale.setScalar(ratio);
      t.mesh.material.opacity = ratio * 0.45;
    }
  }

  function clear() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      particles[i].active = false;
      partMesh.setMatrixAt(i, zeroMatrix);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    for (const r of rings) { r.active = false; r.mesh.visible = false; }
    for (const t of trails) { t.active = false; t.mesh.visible = false; }
    if (popupContainer) popupContainer.textContent = '';
  }

  function dispose() {
    clear();
    scene.remove(partMesh);
    partGeo.dispose();
    partMat.dispose();
    ringGeo.dispose();
    for (const r of rings) {
      scene.remove(r.mesh);
      r.mesh.material.dispose();
    }
    trailGeo.dispose();
    for (const t of trails) {
      scene.remove(t.mesh);
      t.mesh.material.dispose();
    }
  }

  return {
    setQuality(quality) {
      qualityScale = quality === 'low' ? 0.5 : 1.0;
    },
    spawnParticles,
    spawnRing,
    spawnComboBurst,
    spawnTrail,
    spawnComboTrail,
    spawnPopup,
    update,
    clear,
    dispose
  };
}
