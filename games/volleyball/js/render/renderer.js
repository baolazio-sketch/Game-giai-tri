import {
  COURT_HALF_W,
  GROUND_Y,
  NET_HEIGHT,
  NET_HALF_W,
  PLAYER_R,
  BALL_R
} from '../config.js';
import { getCharacterById } from '../content/characters.js';
import { getArenaById } from '../content/arenas.js';
import { getBallById } from '../content/balls.js';
import { createChibiRig, updateChibiRig, disposeChibiRig } from './chibiRig.js';
import { createVfxManager } from './vfx.js';

function buildBallTexture(ballDef) {
  const THREE = window.THREE;
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const cols = ballDef.colors;

  if (ballDef.pattern === 'split') {
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, 0, W, H * 0.48);
    ctx.fillStyle = cols[1];
    ctx.fillRect(0, H * 0.52, W, H * 0.48);
    ctx.fillStyle = cols[2];
    ctx.fillRect(0, H * 0.46, W, H * 0.08);
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, 16, 0, Math.PI * 2);
    ctx.fillStyle = cols[1];
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = cols[2];
    ctx.stroke();
  } else if (ballDef.pattern === 'rainbow') {
    const bandH = H / cols.length;
    cols.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, i * bandH, W, bandH + 1);
    });
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 20, H * 0.3, x - 20, H * 0.7, x, H);
      ctx.stroke();
    }
  } else if (ballDef.pattern === 'rings') {
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = cols[1];
    ctx.fillRect(0, H * 0.22, W, 10);
    ctx.fillStyle = cols[2];
    ctx.fillRect(0, H * 0.72, W, 10);
    ctx.strokeStyle = cols[1];
    ctx.lineWidth = 4;
    ctx.strokeRect(0, H * 0.46, W, 8);
  } else if (ballDef.pattern === 'flame') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, cols[0]);
    g.addColorStop(0.55, cols[1]);
    g.addColorStop(1, cols[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = cols[2];
    for (let x = 0; x < W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.lineTo(x + 16, H * 0.32);
      ctx.lineTo(x + 32, H);
      ctx.fill();
    }
  } else if (ballDef.pattern === 'crystal') {
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? cols[1] : cols[2];
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 32, H * 0.5);
      ctx.lineTo(x, H);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (ballDef.pattern === 'stars') {
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = cols[1];
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.5, W * 0.45, 22, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = cols[2];
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 53) % W);
      const sy = ((i * 37) % H);
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ballDef.pattern === 'spots') {
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, 0, W, H);
    const pts = [[32, 34, 14], [96, 80, 18], [164, 42, 16], [220, 90, 14], [60, 96, 11], [130, 26, 12]];
    pts.forEach(([px, py, r], i) => {
      ctx.fillStyle = i % 2 === 0 ? cols[1] : cols[2];
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // 'stripes' classic volleyball
    ctx.fillStyle = cols[2];
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? cols[0] : cols[1];
      ctx.fillRect((i * W) / 6, 0, W / 6 - 3, H);
    }
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(0, H * 0.48, W, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function disposeGroupContents(group) {
  const geos = new Set();
  const mats = new Set();
  group.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
      else mats.add(obj.material);
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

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

  // Lights
  const hemiLight = new THREE.HemisphereLight(0xfff4d6, 0x3b6e8c, 0.74);
  scene.add(hemiLight);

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

  // Court Floor & Lines
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xf6d37c, roughness: 0.88, metalness: 0.02 });
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(COURT_HALF_W * 2 + 32, 1.2, 46), floorMat);
  floorMesh.position.set(0, -0.6, 14);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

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

  // Net
  const netGroup = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });
  [-2.3, 2.3].forEach((z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, NET_HEIGHT + 0.15, 12), postMat);
    post.position.set(0, (NET_HEIGHT + 0.15) / 2, z);
    post.castShadow = true;
    netGroup.add(post);
  });

  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const topTape = new THREE.Mesh(new THREE.CylinderGeometry(NET_HALF_W, NET_HALF_W, 4.7, 14), tapeMat);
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

  // Decorative Arena Backdrop Group + Ambient Particles (no physics colliders)
  const backdropGroup = new THREE.Group();
  scene.add(backdropGroup);
  const ambientGroup = new THREE.Group();
  scene.add(ambientGroup);
  let ambientSeeds = [];
  let bgEffectsEnabled = true;
  let graphicsQuality = 'high';

  // Ball Mesh
  const ballGroup = new THREE.Group();
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.08 });
  const ballSphere = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 28, 22), ballMat);
  ballSphere.castShadow = true;
  ballGroup.add(ballSphere);

  const ballAura = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R * 1.20, 18, 18),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, depthWrite: false })
  );
  ballGroup.add(ballAura);
  scene.add(ballGroup);

  let currentBallTex = null;
  let ballTrailHex = 0xf97316;

  // Contact shadows directly on floor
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

  const p1Shadow = createContactShadow(PLAYER_R * 1.14);
  p1Shadow.position.z = -0.18;
  const p1bShadow = createContactShadow(PLAYER_R * 1.14);
  p1bShadow.position.z = 0.04;
  p1bShadow.visible = false;
  const p2Shadow = createContactShadow(PLAYER_R * 1.14);
  p2Shadow.position.z = -0.18;
  const p2bShadow = createContactShadow(PLAYER_R * 1.14);
  p2bShadow.position.z = 0.04;
  p2bShadow.visible = false;
  const ballShadow = createContactShadow(BALL_R * 0.92);
  ballShadow.position.z = 0.28;

  let p1Mesh = null;
  let p1bMesh = null;
  let p2Mesh = null;
  let p2bMesh = null;
  let currentLeftCharId = '';
  let currentLeft2CharId = '';
  let currentRightCharId = '';
  let currentRight2CharId = '';
  let currentArenaId = '';
  let currentBallId = '';

  const vfx = createVfxManager(scene, popupContainer);
  const offscreenBallEl = document.getElementById('ball-offscreen-indicator');
  const tmpBallProj = new THREE.Vector3();

  const animTimers = {
    left: { hitFlash: 0, comboFlash: 0, landTimer: 0 },
    left2: { hitFlash: 0, comboFlash: 0, landTimer: 0 },
    right: { hitFlash: 0, comboFlash: 0, landTimer: 0 },
    right2: { hitFlash: 0, comboFlash: 0, landTimer: 0 }
  };

  let shakeIntensity = 0;
  let trailTimer = 0;
  let isPortraitView = false;
  let targetCamFov = 38;
  let targetCamZ = 16.4;
  let targetBaseCamY = 5.35;
  let targetLookY = 4.55;
  let camBaseX = 0;
  let camBaseY = 5.35;
  let camBaseZ = 16.4;
  let currentLookY = 4.55;
  let currentLookX = 0;
  let initializedView = false;

  function addShake(amount) {
    shakeIntensity = Math.min(0.42, shakeIntensity + amount);
  }

  function setCharacters(leftCharDef, rightCharDef, left2CharDef = null, right2CharDef = null) {
    if (leftCharDef.id !== currentLeftCharId) {
      if (p1Mesh) {
        scene.remove(p1Mesh);
        disposeChibiRig(p1Mesh);
      }
      p1Mesh = createChibiRig(leftCharDef, -1);
      scene.add(p1Mesh);
      currentLeftCharId = leftCharDef.id;
    }
    if (rightCharDef.id !== currentRightCharId) {
      if (p2Mesh) {
        scene.remove(p2Mesh);
        disposeChibiRig(p2Mesh);
      }
      p2Mesh = createChibiRig(rightCharDef, 1);
      scene.add(p2Mesh);
      currentRightCharId = rightCharDef.id;
    }
    if (left2CharDef && left2CharDef.id !== currentLeft2CharId) {
      if (p1bMesh) {
        scene.remove(p1bMesh);
        disposeChibiRig(p1bMesh);
      }
      p1bMesh = createChibiRig(left2CharDef, -1);
      scene.add(p1bMesh);
      currentLeft2CharId = left2CharDef.id;
    }
    if (right2CharDef && right2CharDef.id !== currentRight2CharId) {
      if (p2bMesh) {
        scene.remove(p2bMesh);
        disposeChibiRig(p2bMesh);
      }
      p2bMesh = createChibiRig(right2CharDef, 1);
      scene.add(p2bMesh);
      currentRight2CharId = right2CharDef.id;
    }
  }

  function buildBackdrop(arenaDef) {
    disposeGroupContents(backdropGroup);
    disposeGroupContents(ambientGroup);
    ambientSeeds = [];

    const type = arenaDef.backdropType;
    if (type === 'beach') {
      const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(220, 80),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.14 })
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(0, -0.45, -31);
      backdropGroup.add(ocean);

      const sun = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      sun.position.set(16, 12, -33);
      backdropGroup.add(sun);
    } else if (type === 'park' || type === 'forest' || type === 'dino') {
      const treeCol = type === 'forest' ? 0x14532d : (type === 'dino' ? 0x4d7c0f : 0x16a34a);
      const trunkCol = type === 'dino' ? 0x78350f : 0x5c3416;
      const tMat = new THREE.MeshStandardMaterial({ color: trunkCol, roughness: 0.9 });
      const cMat = new THREE.MeshStandardMaterial({ color: treeCol, roughness: 0.7 });
      [-12, -7, -2.5, 3, 8, 13].forEach((tx, idx) => {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 3.2 + (idx % 2), 8), tMat);
        trunk.position.set(tx, 1.4, -12 - (idx % 3) * 3);
        const top = new THREE.Mesh(new THREE.SphereGeometry(1.5 + (idx % 2) * 0.4, 12, 10), cMat);
        top.position.set(tx, 3.4 + (idx % 2), -12 - (idx % 3) * 3);
        backdropGroup.add(trunk, top);
      });
      if (type === 'dino') {
        const volc = new THREE.Mesh(
          new THREE.ConeGeometry(5.5, 9.5, 8),
          new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.95 })
        );
        volc.position.set(-4, 4.2, -24);
        backdropGroup.add(volc);
      }
    } else if (type === 'indoor') {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(60, 22, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
      );
      wall.position.set(0, 9, -15);
      backdropGroup.add(wall);
    } else if (type === 'snow') {
      const mMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.6 });
      [-11, -3, 5, 13].forEach((mx, idx) => {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8 + (idx % 2) * 2.5, 6), mMat);
        peak.position.set(mx, 3.8, -18 - (idx % 2) * 4);
        backdropGroup.add(peak);
      });
    } else if (type === 'space') {
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 24, 20),
        new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.5 })
      );
      planet.position.set(-10, 9.5, -26);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.9, 0.35, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0xa5b4fc })
      );
      ring.position.copy(planet.position);
      ring.rotation.set(1.15, 0.25, 0);
      backdropGroup.add(planet, ring);
    } else if (type === 'clouds') {
      const cMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      [-12, -5, 4, 11].forEach((cx, idx) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), cMat);
        puff.scale.set(1.6, 0.7, 1.0);
        puff.position.set(cx, 1.5 + (idx % 2) * 3, -15);
        backdropGroup.add(puff);
      });
    }

    // Ambient floating background particles
    const ap = arenaDef.ambientParticle;
    if (ap && ap.count > 0) {
      const geo = new THREE.SphereGeometry(0.11, 6, 6);
      const mat = new THREE.MeshBasicMaterial({ color: ap.color, transparent: true, opacity: 0.72 });
      for (let i = 0; i < ap.count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set((Math.random() - 0.5) * 22, 1 + Math.random() * 9, -6 - Math.random() * 10);
        ambientGroup.add(m);
        ambientSeeds.push({ mesh: m, speed: ap.speed * (0.6 + Math.random() * 0.8), phase: Math.random() * 6.28, type: ap.type });
      }
    }
    ambientGroup.visible = bgEffectsEnabled;
  }

  function setArena(arenaDef) {
    if (arenaDef.id === currentArenaId) return;
    currentArenaId = arenaDef.id;
    scene.background.setHex(arenaDef.skyBg);
    scene.fog.color.setHex(arenaDef.fogColor);
    scene.fog.density = arenaDef.fogDensity;
    hemiLight.color.setHex(arenaDef.hemiSky);
    hemiLight.groundColor.setHex(arenaDef.hemiGround);
    sunLight.color.setHex(arenaDef.sunColor);
    sunLight.intensity = arenaDef.sunIntensity;
    floorMat.color.setHex(arenaDef.floorColor);
    lineMat.color.setHex(arenaDef.lineColor);
    postMat.color.setHex(arenaDef.netPostColor);
    tapeMat.color.setHex(arenaDef.netTapeColor);
    buildBackdrop(arenaDef);
  }

  function setBallSkin(ballDef) {
    if (ballDef.id === currentBallId) return;
    currentBallId = ballDef.id;
    if (currentBallTex) {
      currentBallTex.dispose();
      currentBallTex = null;
    }
    currentBallTex = buildBallTexture(ballDef);
    ballMat.map = currentBallTex;
    ballMat.emissive.setHex(ballDef.emissiveHex);
    ballMat.emissiveIntensity = ballDef.emissiveIntensity;
    ballMat.needsUpdate = true;
    ballTrailHex = ballDef.trailColor;
  }

  function applyMatchLoadout(matchState) {
    const is2v2 = matchState.mode === 'p2p2v2';
    setCharacters(
      getCharacterById(matchState.leftCharId),
      getCharacterById(matchState.rightCharId),
      is2v2 ? getCharacterById(matchState.left2CharId || 'robo_blue') : null,
      is2v2 ? getCharacterById(matchState.right2CharId || 'snow_bear') : null
    );
    setArena(getArenaById(matchState.arenaId));
    setBallSkin(getBallById(matchState.ballId));
  }

  function setGraphicsQuality(quality) {
    graphicsQuality = quality === 'low' ? 'low' : 'high';
    renderer.shadowMap.enabled = graphicsQuality === 'high';
    sunLight.castShadow = graphicsQuality === 'high';
    vfx.setQuality(graphicsQuality);
    resize();
  }

  function setBgEffectsEnabled(enabled) {
    bgEffectsEnabled = Boolean(enabled);
    ambientGroup.visible = bgEffectsEnabled;
  }

  function handleEvents(events, localTeam = 'left') {
    for (const ev of events) {
      if (ev.type === 'jump') {
        vfx.spawnRing(ev.x, 0.05, 0, 0xffffff, 2.0);
        vfx.spawnParticles(ev.x, 0.14, 0, 0xfef3c7, 8, 2.8, 1.8, 0.35);
      } else if (ev.type === 'land') {
        if (ev.impactVy > 2.8) {
          animTimers[ev.playerId].landTimer = 0.16;
          vfx.spawnRing(ev.x, 0.05, 0, 0xfde68a, 2.2);
          vfx.spawnParticles(ev.x, 0.12, 0, 0xf6d37c, 8, 3.0, 1.4, 0.36);
        }
      } else if (ev.type === 'dive') {
        vfx.spawnParticles(ev.x, 0.18, 0, 0xfde68a, 10, 3.4, 1.5, 0.34);
      } else if (ev.type === 'combo_activate') {
        animTimers[ev.playerId].comboFlash = 0.35;
        vfx.spawnRing(ev.x, ev.y, 0.1, ev.combo.colorPrimary, 2.8, 0);
        vfx.spawnPopup(cam, ev.x, ev.y + 1.0, `⚡ ${ev.combo.name}!`, 'combo');
      } else if (ev.type === 'combo_hit') {
        animTimers[ev.playerId].comboFlash = 0.42;
        addShake(0.26);
        vfx.spawnComboBurst(ev.x, ev.y, ev.colorPrimary, ev.colorSecondary, ev.archetype);
        vfx.spawnPopup(cam, ev.x, ev.y + 0.9, `🔥 ${ev.comboName}`, 'combo');
      } else if (ev.type === 'ball_hit' && ev.strikeDir !== 'combo') {
        animTimers[ev.playerId].hitFlash = 0.16;
        if (ev.isStrike) {
          vfx.spawnParticles(ev.x, ev.y, 0, 0xfde047, 16, 6.8, 3.0, 0.48);
          vfx.spawnRing(ev.x, ev.y, 0.2, 0xfde047, 3.0, 0);
          vfx.spawnPopup(cam, ev.x, ev.y + 0.8, '⚡ ĐẬP BÓNG!', 'combo');
        } else {
          vfx.spawnParticles(ev.x, ev.y, 0, 0xffffff, 8, 3.8, 1.9, 0.32);
          vfx.spawnRing(ev.x, ev.y, 0.15, 0x7dd3fc, 1.9, 0);
        }
      } else if (ev.type === 'net_hit') {
        vfx.spawnParticles(ev.x, ev.y, 0, 0xffffff, 6, 2.4, 1.2, 0.28);
      } else if (ev.type === 'ground_bounce') {
        vfx.spawnParticles(ev.x, 0.12, 0, 0xf6d37c, 9, 3.2, 1.6, 0.35);
      } else if (ev.type === 'ground_score') {
        vfx.spawnParticles(ev.x, 0.18, 0, 0xf6d37c, 20, 5.8, 2.8, 0.50);
        vfx.spawnRing(ev.x, 0.07, 0, 0xef4444, 3.1);
        if (ev.continuous) {
          // Chế độ liên tục 90s: bóng rơi sân mình -1 đỏ, sân đối phương +1 xanh
          const lost = ev.loserSide === localTeam;
          vfx.spawnPopup(cam, ev.x, 2.1, lost ? '-1' : '+1', lost ? 'score-minus' : 'score-plus');
        } else {
          vfx.spawnPopup(cam, ev.x, 2.1, '+1 ĐIỂM!', 'combo');
        }
      } else if (ev.type === 'match_over') {
        addShake(0.32);
        const burstX = ev.winner === 'left' ? -3.4 : (ev.winner === 'right' ? 3.4 : 0);
        vfx.spawnRing(burstX, 2.2, 0.2, 0xfde047, 4.4, 0);
        vfx.spawnRing(0, 2.8, 0.2, 0x38bdf8, 5.2, 0);
        vfx.spawnParticles(burstX, 2.4, 0.3, 0xfde047, 26, 8.2, 4.8, 0.85);
        vfx.spawnParticles(0, 3.0, 0.3, 0xfb7185, 22, 7.6, 4.4, 0.85);
      }
    }
  }

  function resolveAnimState(side, p, matchState) {
    const t = animTimers[side];
    if (matchState.phase === 'match_over') {
      return matchState.winner === side ? 'win' : 'lose';
    }
    if (matchState.phase === 'point_scored' && matchState.lastPointWinner) {
      return matchState.lastPointWinner === side ? 'win' : 'lose';
    }
    if (t.comboFlash > 0 || matchState.comboCharged[side] > 0) return 'combo';
    if (t.hitFlash > 0) return 'hit';
    if (!p.onGround) return p.vy > 0.4 ? 'jump' : 'fall_land';
    if (t.landTimer > 0) return 'fall_land';
    if (Math.abs(p.vx) > 0.6) return 'move';
    return 'idle';
  }

  function updateShadow(shadowMesh, x, y, baseRadius) {
    const height = Math.max(0, y - baseRadius);
    const scale = Math.max(0.35, 1 - height / 10);
    shadowMesh.position.x = x;
    shadowMesh.scale.setScalar(scale);
    shadowMesh.material.opacity = 0.28 * scale;
  }

  function sync(matchState, rawDt) {
    applyMatchLoadout(matchState);

    const phys = matchState.phys;
    const is2v2 = matchState.mode === 'p2p2v2';
    const dt = matchState.paused ? 0 : rawDt;

    if (dt > 0) {
      for (const side of ['left', 'left2', 'right', 'right2']) {
        const t = animTimers[side];
        if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
        if (t.comboFlash > 0) t.comboFlash = Math.max(0, t.comboFlash - dt);
        if (t.landTimer > 0) t.landTimer = Math.max(0, t.landTimer - dt);
      }

      if (bgEffectsEnabled) {
        for (const seed of ambientSeeds) {
          seed.phase += dt * 1.5;
          if (seed.type === 'snow' || seed.type === 'leaf' || seed.type === 'feather') {
            seed.mesh.position.y -= seed.speed * dt;
            seed.mesh.position.x += Math.sin(seed.phase) * 0.6 * dt;
            if (seed.mesh.position.y < 0.2) seed.mesh.position.y = 10;
          } else {
            seed.mesh.position.y += Math.sin(seed.phase) * 0.4 * dt;
            seed.mesh.position.x += Math.cos(seed.phase * 0.7) * 0.35 * dt;
          }
        }
      }

      vfx.update(dt);
    }

    const pVisualLift = PLAYER_R * 0.20;
    const backZ = is2v2 ? -0.32 : -0.18;
    const frontZ = 0.04;

    if (p1Mesh) {
      p1Mesh.position.set(phys.p1.x, phys.p1.y + pVisualLift, backZ);
      updateChibiRig(p1Mesh, {
        animState: resolveAnimState('left', phys.p1, matchState),
        vx: phys.p1.vx,
        vy: phys.p1.vy,
        onGround: phys.p1.onGround,
        diving: phys.p1.diveTimer > 0,
        diveDir: phys.p1.diveDir,
        comboCharged: matchState.comboCharged.left > 0,
        comboFlash: animTimers.left.comboFlash,
        hitFlash: animTimers.left.hitFlash,
        side: -1
      }, dt);
    }

    if (p1bMesh) {
      p1bMesh.visible = is2v2;
      if (is2v2 && phys.p1b) {
        p1bMesh.position.set(phys.p1b.x, phys.p1b.y + pVisualLift, frontZ);
        updateChibiRig(p1bMesh, {
          animState: resolveAnimState('left2', phys.p1b, matchState),
          vx: phys.p1b.vx,
          vy: phys.p1b.vy,
          onGround: phys.p1b.onGround,
          diving: phys.p1b.diveTimer > 0,
          diveDir: phys.p1b.diveDir,
          comboCharged: (matchState.comboCharged.left2 || 0) > 0,
          comboFlash: animTimers.left2.comboFlash,
          hitFlash: animTimers.left2.hitFlash,
          side: -1
        }, dt);
      }
    }

    if (p2Mesh) {
      p2Mesh.position.set(phys.p2.x, phys.p2.y + pVisualLift, backZ);
      updateChibiRig(p2Mesh, {
        animState: resolveAnimState('right', phys.p2, matchState),
        vx: phys.p2.vx,
        vy: phys.p2.vy,
        onGround: phys.p2.onGround,
        diving: phys.p2.diveTimer > 0,
        diveDir: phys.p2.diveDir,
        comboCharged: matchState.comboCharged.right > 0,
        comboFlash: animTimers.right.comboFlash,
        hitFlash: animTimers.right.hitFlash,
        side: 1
      }, dt);
    }

    if (p2bMesh) {
      p2bMesh.visible = is2v2;
      if (is2v2 && phys.p2b) {
        p2bMesh.position.set(phys.p2b.x, phys.p2b.y + pVisualLift, frontZ);
        updateChibiRig(p2bMesh, {
          animState: resolveAnimState('right2', phys.p2b, matchState),
          vx: phys.p2b.vx,
          vy: phys.p2b.vy,
          onGround: phys.p2b.onGround,
          diving: phys.p2b.diveTimer > 0,
          diveDir: phys.p2b.diveDir,
          comboCharged: (matchState.comboCharged.right2 || 0) > 0,
          comboFlash: animTimers.right2.comboFlash,
          hitFlash: animTimers.right2.hitFlash,
          side: 1
        }, dt);
      }
    }

    updateShadow(p1Shadow, phys.p1.x, phys.p1.y, PLAYER_R);
    p1Shadow.position.z = backZ;
    p1bShadow.visible = is2v2;
    if (is2v2 && phys.p1b) updateShadow(p1bShadow, phys.p1b.x, phys.p1b.y, PLAYER_R);

    updateShadow(p2Shadow, phys.p2.x, phys.p2.y, PLAYER_R);
    p2Shadow.position.z = backZ;
    p2bShadow.visible = is2v2;
    if (is2v2 && phys.p2b) updateShadow(p2bShadow, phys.p2b.x, phys.p2b.y, PLAYER_R);

    // Visual-only separation guard so +20% chibi mesh never covers the ball
    let renderBallX = phys.ball.x;
    let renderBallY = phys.ball.y;
    const minVisualDist = PLAYER_R * 1.18 + BALL_R;
    const activePlayers = is2v2 && phys.p1b && phys.p2b
      ? [phys.p1, phys.p1b, phys.p2, phys.p2b]
      : [phys.p1, phys.p2];
    for (const pl of activePlayers) {
      const dx = renderBallX - pl.x;
      const dy = renderBallY - (pl.y + pVisualLift * 0.6);
      const d = Math.hypot(dx, dy);
      if (d > 1e-4 && d < minVisualDist) {
        const push = minVisualDist - d;
        renderBallX += (dx / d) * push;
        renderBallY = Math.max(GROUND_Y + BALL_R, renderBallY + (dy / d) * push);
      }
    }

    updateShadow(ballShadow, renderBallX, renderBallY, BALL_R);
    ballGroup.position.set(renderBallX, renderBallY, 0.28);
    ballSphere.rotation.z = phys.ball.rot;
    ballSphere.rotation.y += dt * 0.6;
    const comboTrailActive = Boolean(phys.ball.comboFx);
    const ownerPid = comboTrailActive ? (phys.ball.comboFx.ownerPlayerId || phys.ball.comboFx.ownerSide) : null;
    const ownerCharId = ownerPid === 'left2'
      ? matchState.left2CharId
      : (ownerPid === 'right2'
        ? matchState.right2CharId
        : (ownerPid === 'right' ? matchState.rightCharId : matchState.leftCharId));
    const comboOwnerChar = comboTrailActive ? getCharacterById(ownerCharId) : null;
    const comboPrimaryHex = comboTrailActive
      ? (comboOwnerChar ? comboOwnerChar.palette.body : phys.ball.comboFx.colorPrimary)
      : 0xfacc15;
    const comboSecondaryHex = comboTrailActive
      ? (phys.ball.comboFx.colorSecondary || (comboOwnerChar ? comboOwnerChar.palette.accent : 0xffffff))
      : 0xfacc15;

    ballAura.material.opacity = comboTrailActive ? 0.44 : (phys.ball.isStrike ? 0.28 : 0);
    ballAura.material.color.setHex(comboPrimaryHex);

    if (dt > 0 && (phys.ball.isStrike || comboTrailActive) && matchState.phase === 'playing') {
      trailTimer += dt;
      const interval = comboTrailActive ? 0.018 : 0.025;
      if (trailTimer >= interval) {
        trailTimer = 0;
        if (comboTrailActive) {
          const r = (comboPrimaryHex >> 16) & 0xff;
          const g = (comboPrimaryHex >> 8) & 0xff;
          const bCol = comboPrimaryHex & 0xff;
          const elementStyle = (r > 185 && r > bCol + 45)
            ? 'fire'
            : ((bCol > 180 && r > 170 && g > 195) ? 'snow' : (bCol > r + 25 ? 'ice' : 'fire'));
          vfx.spawnComboTrail(renderBallX, renderBallY, 0.22, comboPrimaryHex, comboSecondaryHex, elementStyle);
        } else {
          vfx.spawnTrail(renderBallX, renderBallY, 0.22, ballTrailHex);
        }
      }
    }

    const camDt = Math.min(0.05, Math.max(0.008, rawDt || 0.016));
    const camBlend = Math.min(1, camDt * 6.5);
    if (Math.abs(cam.fov - targetCamFov) > 0.02) {
      cam.fov += (targetCamFov - cam.fov) * camBlend;
      cam.updateProjectionMatrix();
    } else if (cam.fov !== targetCamFov) {
      cam.fov = targetCamFov;
      cam.updateProjectionMatrix();
    }

    camBaseZ += (targetCamZ - camBaseZ) * camBlend;

    // Camera stays fixed in both Portrait and Landscape so both players remain visible at all times
    camBaseX += (0 - camBaseX) * camBlend;
    camBaseY += (targetBaseCamY - camBaseY) * camBlend;

    currentLookX += (0 - currentLookX) * camBlend;
    currentLookY += (targetLookY - currentLookY) * camBlend;

    let shakeX = 0;
    let shakeY = 0;
    if (dt > 0 && shakeIntensity > 0.001) {
      shakeX = (Math.random() - 0.5) * shakeIntensity;
      shakeY = (Math.random() - 0.5) * shakeIntensity;
      shakeIntensity *= Math.pow(0.004, dt);
    } else if (dt > 0) {
      shakeIntensity = 0;
    }

    cam.position.set(camBaseX + shakeX, camBaseY + shakeY, camBaseZ);
    cam.lookAt(currentLookX + shakeX * 0.3, currentLookY + shakeY * 0.3, 0);
    cam.updateMatrixWorld();

    if (offscreenBallEl) {
      if (matchState.phase === 'playing') {
        tmpBallProj.set(renderBallX, renderBallY + BALL_R * 0.4, 0.28).project(cam);
        if (tmpBallProj.y > 0.94) {
          const px = Math.max(36, Math.min(window.innerWidth - 36, (tmpBallProj.x * 0.5 + 0.5) * window.innerWidth));
          offscreenBallEl.style.display = 'block';
          offscreenBallEl.style.left = `${px}px`;
        } else {
          offscreenBallEl.style.display = 'none';
        }
      } else {
        offscreenBallEl.style.display = 'none';
      }
    }
  }

  function resize(immediate = !initializedView) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isSmallTouch = Math.min(w, h) <= 560;
    const maxDpr = graphicsQuality === 'low' ? 1 : (isSmallTouch ? 1.75 : 2);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(w, h, false);
    const asp = w / Math.max(1, h);
    cam.aspect = asp;
    const isPortraitOrNarrow = asp < 0.95;
    isPortraitView = isPortraitOrNarrow;
    const touchActive = Boolean(typeof document !== 'undefined' && document.getElementById('touch-controls')?.classList.contains('active'));
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const useSafeLandscape = !isPortraitView && (isSmallTouch || touchActive || (isTouchDevice && h <= 640));

    if (isPortraitView) {
      // Dedicated Fixed Full-Court Portrait Mode: keep BOTH players and full width visible in middle 50%
      targetCamFov = 44;
      const halfTanV = Math.tan((targetCamFov * Math.PI) / 360);
      const halfTanH = halfTanV * Math.max(0.28, asp);
      const neededHalfW = COURT_HALF_W + 0.35;
      targetCamZ = Math.max(18.0, neededHalfW / halfTanH, 5.4 / halfTanV);
      targetBaseCamY = 5.0;
      targetLookY = 3.2;
    } else if (useSafeLandscape) {
      // Method 1 (Centered Safe-Frame): center court horizontally (20%-80%) and lift ground above bottom touch controls (~76% screen height)
      targetCamFov = 38;
      const halfTanV = Math.tan((targetCamFov * Math.PI) / 360);
      const halfTanH = halfTanV * Math.max(0.5, asp);
      const neededHalfW = COURT_HALF_W + 3.0;
      const neededHalfH = 6.75;
      targetCamZ = Math.max(18.8, neededHalfW / halfTanH, neededHalfH / halfTanV);
      targetBaseCamY = 4.65;
      targetLookY = 3.55;
    } else {
      // Desktop / non-touch landscape framing
      targetCamFov = 38;
      const halfTanV = Math.tan((targetCamFov * Math.PI) / 360);
      const halfTanH = halfTanV * Math.max(0.5, asp);
      const neededHalfW = COURT_HALF_W + 0.35;
      const neededHalfH = 5.65;
      targetCamZ = Math.max(15.2, neededHalfW / halfTanH, neededHalfH / halfTanV);
      targetBaseCamY = 5.35;
      targetLookY = 4.55;
    }

    if (immediate) {
      cam.fov = targetCamFov;
      camBaseX = 0;
      camBaseY = targetBaseCamY;
      camBaseZ = targetCamZ;
      currentLookX = 0;
      currentLookY = targetLookY;
      cam.position.set(camBaseX, camBaseY, camBaseZ);
      cam.lookAt(currentLookX, currentLookY, 0);
      initializedView = true;
    }
    cam.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, cam);
  }

  function clearVfx() {
    vfx.clear();
    shakeIntensity = 0;
    if (offscreenBallEl) offscreenBallEl.style.display = 'none';
    animTimers.left = { hitFlash: 0, comboFlash: 0, landTimer: 0 };
    animTimers.left2 = { hitFlash: 0, comboFlash: 0, landTimer: 0 };
    animTimers.right = { hitFlash: 0, comboFlash: 0, landTimer: 0 };
    animTimers.right2 = { hitFlash: 0, comboFlash: 0, landTimer: 0 };
  }

  function dispose() {
    clearVfx();
    vfx.dispose();
    if (p1Mesh) disposeChibiRig(p1Mesh);
    if (p1bMesh) disposeChibiRig(p1bMesh);
    if (p2Mesh) disposeChibiRig(p2Mesh);
    if (p2bMesh) disposeChibiRig(p2bMesh);
    disposeGroupContents(backdropGroup);
    disposeGroupContents(ambientGroup);
    if (currentBallTex) currentBallTex.dispose();
    renderer.dispose();
  }

  return {
    resize,
    setCharacters,
    setArena,
    setBallSkin,
    setGraphicsQuality,
    setBgEffectsEnabled,
    handleEvents,
    sync,
    render,
    clearVfx,
    dispose
  };
}
