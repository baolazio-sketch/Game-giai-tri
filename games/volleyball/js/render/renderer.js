import {
  COURT_HALF_W,
  GROUND_Y,
  NET_HEIGHT,
  NET_HALF_W,
  PLAYER_R,
  BALL_R
} from '../config.js';
import { createVfxManager } from './vfx.js';

export function createSceneRenderer(canvas, popupContainer) {
  const THREE = window.THREE;
  if (!THREE || !canvas) {
    throw new Error('WebGL / Three.js không khả dụng trên trình duyệt này.');
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x66ccff);
  scene.fog = new THREE.FogExp2(0x95ddff, 0.006);

  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 160);
  const baseCamPos = new THREE.Vector3(0, 5.4, 17.5);
  cam.position.copy(baseCamPos);
  cam.lookAt(0, 2.35, 0);

  // Lighting
  scene.add(new THREE.HemisphereLight(0xfff4d6, 0x3b6e8c, 0.74));
  const sunLight = new THREE.DirectionalLight(0xffe6b8, 1.32);
  sunLight.position.set(7, 15, 10);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -11.5;
  sunLight.shadow.camera.right = 11.5;
  sunLight.shadow.camera.top = 10;
  sunLight.shadow.camera.bottom = -4;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 38;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.42);
  rimLight.position.set(-8, 6, -8);
  scene.add(rimLight);

  // Beach Sand Court & Ocean
  const sandMesh = new THREE.Mesh(
    new THREE.BoxGeometry(COURT_HALF_W * 2 + 32, 1.2, 46),
    new THREE.MeshStandardMaterial({ color: 0xf6d37c, roughness: 0.88, metalness: 0.02 })
  );
  sandMesh.position.set(0, -0.6, 14);
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const frontLine = new THREE.Mesh(new THREE.BoxGeometry(COURT_HALF_W * 2, 0.03, 0.14), lineMat);
  frontLine.position.set(0, 0.015, 2.2);
  frontLine.receiveShadow = true;
  scene.add(frontLine);

  const backLine = frontLine.clone();
  backLine.position.z = -2.2;
  scene.add(backLine);

  [-COURT_HALF_W, 0, COURT_HALF_W].forEach((lx) => {
    const sideLine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 4.54), lineMat);
    sideLine.position.set(lx, 0.015, 0);
    sideLine.receiveShadow = true;
    scene.add(sideLine);
  });

  const oceanMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 80),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.14 })
  );
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, -0.45, -31);
  scene.add(oceanMesh);

  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  sunMesh.position.set(16, 12, -33);
  scene.add(sunMesh);

  // Sky clouds (purely decorative background)
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  [[-10, 9.2, -16, 1.0], [2, 10.2, -18, 0.8], [11, 8.6, -15, 1.15]].forEach(([cx, cy, cz, sc]) => {
    const cg = new THREE.Group();
    [[-0.8, 0, 0.7], [0, 0.25, 0.95], [0.85, 0.05, 0.65]].forEach(([ox, oy, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set(ox, oy, 0);
      cg.add(puff);
    });
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(sc);
    scene.add(cg);
    clouds.push({ group: cg, speed: 0.35 + sc * 0.15 });
  });

  // 3D Net matching NET_HEIGHT & NET_HALF_W
  const netGroup = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });
  [-2.3, 2.3].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, NET_HEIGHT + 0.15, 12), postMat);
    post.position.set(0, (NET_HEIGHT + 0.15) / 2, z);
    post.castShadow = true;
    netGroup.add(post);
  });

  const topTape = new THREE.Mesh(
    new THREE.CylinderGeometry(NET_HALF_W, NET_HALF_W, 4.7, 14),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  topTape.rotation.x = Math.PI / 2;
  topTape.position.set(0, NET_HEIGHT - NET_HALF_W, 0);
  topTape.castShadow = true;
  netGroup.add(topTape);

  const netMesh = new THREE.Mesh(
    new THREE.BoxGeometry(NET_HALF_W * 1.4, NET_HEIGHT - 0.55, 4.5),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.58, roughness: 0.8 })
  );
  netMesh.position.set(0, (NET_HEIGHT + 0.25) / 2, 0);
  netGroup.add(netMesh);
  scene.add(netGroup);

  // 3D Ball Mesh
  function createBallMesh() {
    const g = new THREE.Group();
    const topMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.1 });
    const topHalf = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      topMat
    );
    topHalf.castShadow = true;
    g.add(topHalf);

    const botHalf = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 28, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.1 })
    );
    botHalf.castShadow = true;
    g.add(botHalf);

    const band = new THREE.Mesh(
      new THREE.TorusGeometry(BALL_R * 0.99, 0.042, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    band.rotation.x = Math.PI / 2;
    g.add(band);

    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R * 1.32, 18, 18),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, depthWrite: false })
    );
    g.add(aura);
    g.userData.aura = aura;
    g.userData.topMat = topMat;
    return g;
  }

  const ballMesh = createBallMesh();
  scene.add(ballMesh);

  // Contact shadow discs directly on ground for crisp 3D spatial depth reading
  function createContactShadow(radius) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x1f1609,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = GROUND_Y + 0.022;
    scene.add(m);
    return m;
  }

  const p1Shadow = createContactShadow(PLAYER_R * 0.95);
  const p2Shadow = createContactShadow(PLAYER_R * 0.95);
  const ballShadow = createContactShadow(BALL_R * 1.05);

  // Expressive Chibi Placeholder Rig (purely visual; physics hitbox stays invariant)
  function createChibiPlaceholder(palette, side) {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.add(model);

    const bodyMat = new THREE.MeshStandardMaterial({ color: palette.body, roughness: 0.42, metalness: 0.05 });
    const accentMat = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.5 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: palette.cheek, roughness: 0.5 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(PLAYER_R, 28, 24), bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    model.add(body);

    [-0.26, 0.26].forEach((fx) => {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), accentMat);
      foot.scale.set(1.2, 0.7, 1.3);
      foot.position.set(fx, -PLAYER_R + 0.08, 0.12);
      foot.castShadow = true;
      model.add(foot);
    });

    if (palette.ear === 'pointy') {
      [-1, 1].forEach((dir) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 14), bodyMat);
        ear.position.set(dir * 0.42, PLAYER_R + 0.1, 0);
        ear.rotation.z = -dir * 0.42;
        ear.castShadow = true;
        model.add(ear);
      });
    } else {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.52, 14),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.3 })
      );
      horn.position.set(0, PLAYER_R + 0.14, 0.1);
      model.add(horn);
    }

    const face = new THREE.Group();
    face.position.set(side === -1 ? 0.18 : -0.18, 0.08, PLAYER_R * 0.82);
    model.add(face);

    [-0.21, 0.21].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), eyeMat);
      eye.position.set(ex, 0.08, 0);
      face.add(eye);
    });

    [-0.35, 0.35].forEach((cx) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), cheekMat);
      cheek.scale.set(1.2, 0.8, 0.5);
      cheek.position.set(cx, -0.1, -0.04);
      face.add(cheek);
    });

    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(PLAYER_R * 1.18, 0.065, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, depthWrite: false })
    );
    aura.rotation.x = Math.PI / 2;
    model.add(aura);

    root.userData.model = model;
    root.userData.aura = aura;
    return root;
  }

  const p1Mesh = createChibiPlaceholder({ body: 0xfacc15, accent: 0xca8a04, cheek: 0xef4444, ear: 'pointy' }, -1);
  const p2Mesh = createChibiPlaceholder({ body: 0xfb923c, accent: 0xc2410c, cheek: 0xfde047, ear: 'horn' }, 1);
  scene.add(p1Mesh);
  scene.add(p2Mesh);

  const vfx = createVfxManager(scene, popupContainer);

  // Purely visual animation state per player (does NOT alter physics coordinates)
  const vis = {
    left:  { scaleX: 1, scaleY: 1, rotZ: 0, auraTimer: 0 },
    right: { scaleX: 1, scaleY: 1, rotZ: 0, auraTimer: 0 }
  };

  let shakeIntensity = 0;
  let trailTimer = 0;
  let camZBase = 17.5;

  function addShake(amount) {
    shakeIntensity = Math.min(0.5, shakeIntensity + amount);
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'jump') {
        const v = vis[ev.playerId];
        v.scaleX = 0.78;
        v.scaleY = 1.32;
        vfx.spawnRing(ev.x, 0.05, 0, 0xffffff, 2.0);
        vfx.spawnParticles(ev.x, 0.14, 0, 0xfef3c7, 8, 2.8, 1.8, 0.35);
      } else if (ev.type === 'land') {
        const v = vis[ev.playerId];
        if (ev.impactVy > 3.0) {
          v.scaleX = 1.30;
          v.scaleY = 0.74;
          vfx.spawnRing(ev.x, 0.05, 0, 0xfde68a, 2.2);
          vfx.spawnParticles(ev.x, 0.12, 0, 0xf6d37c, 9, 3.0, 1.4, 0.36);
        }
      } else if (ev.type === 'dive') {
        const v = vis[ev.playerId];
        v.scaleX = 1.26;
        v.scaleY = 0.78;
        vfx.spawnParticles(ev.x, 0.18, 0, 0xfde68a, 10, 3.4, 1.5, 0.34);
      } else if (ev.type === 'ball_hit') {
        const v = vis[ev.playerId];
        v.scaleX = 1.22;
        v.scaleY = 0.82;
        if (ev.isStrike) {
          v.auraTimer = 0.32;
          addShake(0.30);
          vfx.spawnParticles(ev.x, ev.y, 0, 0xfde047, 18, 7.2, 3.2, 0.50);
          vfx.spawnParticles(ev.x, ev.y, 0, 0xf97316, 12, 5.8, 2.2, 0.42);
          vfx.spawnRing(ev.x, ev.y, 0.2, 0xfde047, 3.2, 0);
          vfx.spawnPopup(cam, ev.x, ev.y + 0.85, '⚡ ĐẬP BÓNG!', 'combo');
        } else {
          addShake(0.07);
          vfx.spawnParticles(ev.x, ev.y, 0, 0xffffff, 9, 4.0, 2.0, 0.34);
          vfx.spawnRing(ev.x, ev.y, 0.15, 0x7dd3fc, 2.0, 0);
        }
      } else if (ev.type === 'net_hit') {
        vfx.spawnParticles(ev.x, ev.y, 0, 0xffffff, 6, 2.4, 1.2, 0.28);
      } else if (ev.type === 'ground_bounce') {
        vfx.spawnParticles(ev.x, 0.12, 0, 0xf6d37c, 10, 3.2, 1.6, 0.35);
      } else if (ev.type === 'ground_score') {
        addShake(0.28);
        vfx.spawnParticles(ev.x, 0.18, 0, 0xf6d37c, 22, 6.0, 3.0, 0.52);
        vfx.spawnRing(ev.x, 0.07, 0, 0xef4444, 3.2);
        vfx.spawnPopup(cam, ev.x, 2.1, '+1 ĐIỂM!', 'combo');
      }
    }
  }

  function updateVisualPlayer(mesh, p, v, dt) {
    if (v.auraTimer > 0) v.auraTimer = Math.max(0, v.auraTimer - dt);
    const targetRot = p.diveTimer > 0
      ? -p.diveDir * 0.45
      : -(p.vx / 8.4) * 0.12;
    v.rotZ += (targetRot - v.rotZ) * Math.min(1, dt * 14);
    v.scaleX += (1 - v.scaleX) * Math.min(1, dt * 13);
    v.scaleY += (1 - v.scaleY) * Math.min(1, dt * 13);

    mesh.position.set(p.x, p.y, 0);
    mesh.userData.model.scale.set(v.scaleX, v.scaleY, v.scaleX);
    mesh.userData.model.rotation.z = v.rotZ;
    mesh.userData.aura.material.opacity = v.auraTimer > 0 ? 0.85 : 0;
  }

  function updateShadow(shadowMesh, x, y, baseRadius) {
    const height = Math.max(0, y - baseRadius);
    const scale = Math.max(0.35, 1 - height / 10);
    shadowMesh.position.x = x;
    shadowMesh.scale.setScalar(scale);
    shadowMesh.material.opacity = 0.28 * scale;
  }

  function sync(matchState, rawDt) {
    const phys = matchState.phys;
    const dt = matchState.paused ? 0 : rawDt;

    if (dt > 0) {
      // Gentle cloud drift
      for (const c of clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 18) c.group.position.x = -18;
      }

      vfx.update(dt);
    }

    updateVisualPlayer(p1Mesh, phys.p1, vis.left, dt);
    updateVisualPlayer(p2Mesh, phys.p2, vis.right, dt);

    updateShadow(p1Shadow, phys.p1.x, phys.p1.y, PLAYER_R);
    updateShadow(p2Shadow, phys.p2.x, phys.p2.y, PLAYER_R);
    updateShadow(ballShadow, phys.ball.x, phys.ball.y, BALL_R);

    ballMesh.position.set(phys.ball.x, phys.ball.y, 0);
    ballMesh.rotation.z = phys.ball.rot;
    ballMesh.userData.aura.material.opacity = phys.ball.isStrike ? 0.38 : 0;
    ballMesh.userData.topMat.emissive.setHex(phys.ball.isStrike ? 0xd97706 : 0x000000);

    if (dt > 0 && phys.ball.isStrike && matchState.phase === 'playing') {
      trailTimer += dt;
      if (trailTimer >= 0.024) {
        trailTimer = 0;
        vfx.spawnTrail(phys.ball.x, phys.ball.y, 0, 0xf97316);
      }
    }

    // Smooth camera tracking + decay shake (frozen while paused)
    if (dt > 0) {
      const targetCamX = phys.ball.x * 0.14;
      const targetCamY = baseCamPos.y + Math.max(0, (phys.ball.y - 4.2) * 0.12);
      cam.position.x += (targetCamX - cam.position.x) * Math.min(1, dt * 4.5);
      cam.position.y += (targetCamY - cam.position.y) * Math.min(1, dt * 4.5);
      cam.position.z = camZBase;

      if (shakeIntensity > 0.001) {
        cam.position.x += (Math.random() - 0.5) * shakeIntensity;
        cam.position.y += (Math.random() - 0.5) * shakeIntensity;
        shakeIntensity *= Math.pow(0.03, dt);
      } else {
        shakeIntensity = 0;
      }
      cam.lookAt(phys.ball.x * 0.10, 2.35, 0);
    }
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    const asp = w / Math.max(1, h);
    cam.aspect = asp;
    cam.fov = asp < 0.9 ? 50 : 40;
    const halfTanV = Math.tan((cam.fov * Math.PI) / 360);
    const halfTanH = halfTanV * Math.max(0.25, asp);
    const neededHalfW = COURT_HALF_W + 0.9;
    const zForWidth = neededHalfW / halfTanH;
    const zForHeight = 6.2 / halfTanV;
    camZBase = Math.max(17.5, zForWidth, zForHeight);
    cam.position.z = camZBase;
    cam.lookAt(0, 2.35, 0);
    cam.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, cam);
  }

  function clearVfx() {
    vfx.clear();
    shakeIntensity = 0;
  }

  function dispose() {
    vfx.dispose();
    renderer.dispose();
  }

  return {
    resize,
    handleEvents,
    sync,
    render,
    clearVfx,
    dispose
  };
}
