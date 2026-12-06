import * as THREE from 'three';
import {
  applyWorldBoxUVs,
  createContactShadowTexture,
  type DisposableRegistry,
} from '../graphics';
import type { ArchiveChoreographyFrame } from '../engines/archiveActivityDirector';

export interface LivingArchiveTargets {
  readonly queryAnchorWorld: THREE.Vector3;
  readonly hopWaypoints: readonly THREE.Vector3[];
  readonly topCandidateWorlds: readonly THREE.Vector3[];
  readonly isObsidian: boolean;
  readonly cutawayEnabled: boolean;
}

export interface LivingArchiveActorsController {
  readonly rootGroup: THREE.Group;
  readonly syncTargets: (targets: LivingArchiveTargets) => void;
  readonly update: (
    dt: number,
    elapsedSec: number,
    paused: boolean,
    frame: ArchiveChoreographyFrame,
  ) => void;
  readonly dispose: () => void;
}

export interface LivingArchiveMaterials {
  readonly travertineWallMat: THREE.MeshStandardMaterial;
  readonly oakDeckMat: THREE.MeshStandardMaterial;
  readonly walnutSlatMat: THREE.MeshStandardMaterial;
  readonly brassMat: THREE.MeshStandardMaterial;
  readonly titaniumMat: THREE.MeshStandardMaterial;
}

const TERRACE_CENTER = new THREE.Vector3(-3.42, -2.14, 3.38);
const TERRACE_DECK_Y = -2.08;
const ARCHITECT_WORLD = new THREE.Vector3(-3.78, TERRACE_DECK_Y, 3.26);
const CONSOLE_WORLD = new THREE.Vector3(-2.96, TERRACE_DECK_Y, 3.62);
const CONSOLE_EMITTER_WORLD = new THREE.Vector3(-2.96, TERRACE_DECK_Y + 1.24, 3.62);
const PROBE_STANDBY_WORLD = new THREE.Vector3(-2.42, 0.32, 3.04);

const UP_AXIS = new THREE.Vector3(0, 1, 0);

function createConsoleScreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep archival obsidian glass backdrop
  ctx.fillStyle = '#0d1524';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle vector coordinate grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 24; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 24; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Header strip
  ctx.fillStyle = 'rgba(30, 58, 138, 0.55)';
  ctx.fillRect(14, 14, 484, 34);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 484, 34);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('VECTRADOC // HNSW QUERY CONSOLE', 26, 36);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('0% HALLUC.', 392, 36);

  // Left panel: Embedding Waveform Bars
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(16, 62, 224, 122);
  ctx.strokeStyle = 'rgba(226, 179, 84, 0.5)';
  ctx.strokeRect(16, 62, 224, 122);
  ctx.fillStyle = '#e2b354';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('EMBED 1536-D · RRF k=60', 26, 82);

  const barHeights = [34, 58, 42, 74, 62, 84, 49, 68, 78, 52, 64, 40, 70, 56];
  for (let i = 0; i < barHeights.length; i++) {
    const bx = 28 + i * 14.5;
    const bh = barHeights[i];
    ctx.fillStyle = i % 3 === 0 ? '#f59e0b' : '#22d3ee';
    ctx.fillRect(bx, 174 - bh, 9, bh);
  }

  // Right panel: HNSW L2 -> L1 -> L0 Traversal Schematic
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(256, 62, 240, 122);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.strokeRect(256, 62, 240, 122);
  ctx.fillStyle = '#22d3ee';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('HNSW STRATA L2 -> L1 -> L0', 268, 82);

  const nodes: Array<[number, number, string]> = [
    [296, 106, '#38bdf8'],
    [364, 128, '#22d3ee'],
    [438, 152, '#f59e0b'],
    [468, 120, '#34d399'],
  ];
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nodes[0][0], nodes[0][1]);
  ctx.lineTo(nodes[1][0], nodes[1][1]);
  ctx.lineTo(nodes[2][0], nodes[2][1]);
  ctx.lineTo(nodes[3][0], nodes[3][1]);
  ctx.stroke();
  for (const [nx, ny, col] of nodes) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bottom citation ticker
  ctx.fillStyle = 'rgba(6, 78, 59, 0.65)';
  ctx.fillRect(16, 198, 480, 42);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 198, 480, 42);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('[1] RFC-SLA-45MS  [2] REDIS-LUA  [3] SOC2-GUARD', 28, 224);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSlateScreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 192);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 116, 180);

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(16, 18, 96, 14);
  ctx.fillStyle = '#e2b354';
  ctx.fillRect(16, 44, 72, 8);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(16, 62, 88, 8);
  ctx.fillStyle = '#94a3b8';
  for (let row = 0; row < 6; row++) {
    ctx.fillRect(16, 86 + row * 14, 92 - (row % 3) * 16, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function evalQuadBezier(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  t: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const omt = 1 - t;
  const a = omt * omt;
  const b = 2 * omt * t;
  const c = t * t;
  return out.set(
    a * p0.x + b * p1.x + c * p2.x,
    a * p0.y + b * p1.y + c * p2.y,
    a * p0.z + b * p1.z + c * p2.z,
  );
}

function buildKnowledgeArchitect(
  registry: DisposableRegistry,
  mats: LivingArchiveMaterials,
): {
  group: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  skinMat: THREE.MeshStandardMaterial;
  slateScreenMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.position.copy(ARCHITECT_WORLD);
  group.rotation.y = 0.54; // 3/4 portrait toward camera + right toward console & observatory

  const skinMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#e8baa0',
      emissive: '#4d2b1d',
      emissiveIntensity: 0.16,
      roughness: 0.54,
      metalness: 0.02,
    }),
  );
  const hairMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#2a1c14',
      roughness: 0.46,
      metalness: 0.06,
    }),
  );
  const blazerMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#2b4064',
      emissive: '#0f1c33',
      emissiveIntensity: 0.12,
      roughness: 0.54,
      metalness: 0.08,
    }),
  );
  const lapelMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1e2f4d',
      roughness: 0.48,
      metalness: 0.12,
    }),
  );
  const shirtMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f5efe4',
      emissive: '#3d362c',
      emissiveIntensity: 0.08,
      roughness: 0.62,
      metalness: 0.02,
    }),
  );
  const trouserMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1e2433',
      roughness: 0.64,
      metalness: 0.05,
    }),
  );
  const shoeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#3b2418',
      roughness: 0.38,
      metalness: 0.14,
    }),
  );
  const scleraMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.02,
    }),
  );
  const irisMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.24,
      metalness: 0.05,
    }),
  );
  const pupilMat = registry.track(
    new THREE.MeshBasicMaterial({ color: '#090d16' }),
  );
  const catchlightMat = registry.track(
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );
  const browMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#261810',
      roughness: 0.55,
      metalness: 0.02,
    }),
  );
  const mouthMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#b85d52',
      emissive: '#6e2d26',
      emissiveIntensity: 0.18,
      roughness: 0.44,
      metalness: 0.02,
    }),
  );
  const glassesRimMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#dbe6f5',
      roughness: 0.20,
      metalness: 0.88,
    }),
  );
  const glassesLensMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  );

  // 1. Grounded Shoes & Tailored Legs (y = 0.00 to 0.94)
  const shoeGeo = registry.track(new THREE.CapsuleGeometry(0.058, 0.13, 6, 12));
  shoeGeo.rotateX(Math.PI / 2);
  const legGeo = registry.track(new THREE.CylinderGeometry(0.088, 0.064, 0.86, 14));

  for (const side of [-1, 1] as const) {
    const xOff = side * 0.115;
    const zOff = side === 1 ? 0.03 : -0.02;

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(xOff, 0.055, zOff + 0.045);
    shoe.rotation.y = side * 0.08;
    shoe.scale.set(1.0, 0.85, 1.0);
    shoe.castShadow = true;
    group.add(shoe);

    const leg = new THREE.Mesh(legGeo, trouserMat);
    leg.position.set(xOff, 0.50, zOff);
    leg.castShadow = true;
    group.add(leg);
  }

  // Pelvis / hip transition
  const pelvisGeo = registry.track(new THREE.CylinderGeometry(0.185, 0.195, 0.18, 16));
  const pelvis = new THREE.Mesh(pelvisGeo, trouserMat);
  pelvis.position.set(0, 0.94, 0);
  pelvis.scale.set(1.04, 1.0, 0.68);
  group.add(pelvis);

  // 2. Upper Torso & Tailored Slate-Indigo Blazer over Crisp Cream Shirt
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.98, 0);
  group.add(torsoGroup);

  const jacketBodyGeo = registry.track(new THREE.CylinderGeometry(0.228, 0.182, 0.56, 18));
  const jacketBody = new THREE.Mesh(jacketBodyGeo, blazerMat);
  jacketBody.position.set(0, 0.28, 0);
  jacketBody.scale.set(1.06, 1.0, 0.66);
  jacketBody.castShadow = true;
  torsoGroup.add(jacketBody);

  // Blazer lower hem tail
  const jacketHemGeo = registry.track(new THREE.CylinderGeometry(0.192, 0.215, 0.14, 18));
  const jacketHem = new THREE.Mesh(jacketHemGeo, blazerMat);
  jacketHem.position.set(0, -0.03, -0.005);
  jacketHem.scale.set(1.06, 1.0, 0.68);
  torsoGroup.add(jacketHem);

  // Crisp Cream Shirt V-Placket Front (visibly framed by open blazer lapels)
  const shirtFrontGeo = registry.track(new THREE.CylinderGeometry(0.115, 0.068, 0.44, 14));
  const shirtFront = new THREE.Mesh(shirtFrontGeo, shirtMat);
  shirtFront.position.set(0, 0.31, 0.088);
  shirtFront.scale.set(1.0, 1.0, 0.62);
  torsoGroup.add(shirtFront);

  // Crisp Shirt Collar Band
  const collarGeo = registry.track(new THREE.TorusGeometry(0.084, 0.018, 8, 20));
  collarGeo.rotateX(Math.PI / 2);
  const shirtCollar = new THREE.Mesh(collarGeo, shirtMat);
  shirtCollar.position.set(0, 0.555, 0.012);
  torsoGroup.add(shirtCollar);

  // Tailored Left & Right Notched Lapels
  const lapelGeo = registry.track(new THREE.BoxGeometry(0.068, 0.34, 0.032));
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(lapelGeo, lapelMat);
    lapel.position.set(side * 0.095, 0.37, 0.125);
    lapel.rotation.z = side * 0.22;
    lapel.rotation.y = -side * 0.24;
    torsoGroup.add(lapel);
  }

  // Brushed-Brass AI Architect Lapel Pin & Blazer Buttons
  const pinGeo = registry.track(new THREE.OctahedronGeometry(0.020, 0));
  const lapelPin = new THREE.Mesh(pinGeo, mats.brassMat);
  lapelPin.position.set(0.118, 0.42, 0.142);
  torsoGroup.add(lapelPin);

  const btnGeo = registry.track(new THREE.CylinderGeometry(0.014, 0.014, 0.010, 10));
  btnGeo.rotateX(Math.PI / 2);
  for (const by of [0.16, 0.06]) {
    const btn = new THREE.Mesh(btnGeo, mats.brassMat);
    btn.position.set(0.02, by, 0.142);
    torsoGroup.add(btn);
  }

  // Sculpted Rounded Shoulder Caps
  const shoulderCapGeo = registry.track(new THREE.SphereGeometry(0.105, 14, 12));
  for (const side of [-1, 1] as const) {
    const cap = new THREE.Mesh(shoulderCapGeo, blazerMat);
    cap.position.set(side * 0.235, 0.49, 0.0);
    cap.scale.set(0.95, 0.92, 0.85);
    torsoGroup.add(cap);
  }

  // 3. Neck & Expressive Open 3D Head (pivoted at torso top y = 0.56)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.01);
  torsoGroup.add(headGroup);

  const neckGeo = registry.track(new THREE.CylinderGeometry(0.064, 0.076, 0.14, 14));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.055, 0);
  headGroup.add(neck);

  // Warm sculpted cranium (open bright face on +Z)
  const headGeo = registry.track(new THREE.SphereGeometry(0.184, 24, 20));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.set(0, 0.22, 0.0);
  headMesh.scale.set(0.92, 1.07, 0.95);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle sculpted ears
  const earGeo = registry.track(new THREE.SphereGeometry(0.036, 10, 10));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.166, 0.215, -0.012);
    ear.scale.set(0.42, 1.05, 0.72);
    headGroup.add(ear);
  }

  // CRITICAL HAIR CRAFT: Back-tilted hair dome (thetaLength = 0.48*PI <= 0.5*PI, rotation.x = -0.44, z = -0.025)
  // Creates a natural modern hairline well above the eyebrows while leaving forehead, brows, eyes, nose, and smile 100% OPEN & BRIGHT!
  const hairCrownGeo = registry.track(
    new THREE.SphereGeometry(0.198, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
  );
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.position.set(0, 0.232, -0.024);
  hairCrown.rotation.x = -0.44;
  hairCrown.scale.set(0.97, 1.06, 1.02);
  headGroup.add(hairCrown);

  // Back nape sculpted hair fullness (strictly behind Z < -0.06)
  const hairBackGeo = registry.track(new THREE.SphereGeometry(0.162, 16, 12));
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.position.set(0, 0.185, -0.088);
  hairBack.scale.set(1.0, 1.04, 0.78);
  headGroup.add(hairBack);

  // Neat side temple sweeps framing the upper sides (strictly behind Z = -0.015, never covering eyes/glasses)
  const templeGeo = registry.track(new THREE.SphereGeometry(0.068, 12, 10));
  for (const side of [-1, 1] as const) {
    const temple = new THREE.Mesh(templeGeo, hairMat);
    temple.position.set(side * 0.160, 0.278, -0.018);
    temple.scale.set(0.46, 1.18, 0.96);
    headGroup.add(temple);
  }

  // Stylized modern side-parted top hair wave perched cleanly high above forehead (y = 0.365..0.415, eyebrows at 0.264)
  const crestGeo = registry.track(new THREE.SphereGeometry(0.145, 18, 14));
  const hairCrest = new THREE.Mesh(crestGeo, hairMat);
  hairCrest.position.set(-0.02, 0.365, 0.036);
  hairCrest.rotation.z = 0.16;
  hairCrest.rotation.x = -0.22;
  hairCrest.scale.set(1.16, 0.48, 0.88);
  headGroup.add(hairCrest);

  const sideSwoopGeo = registry.track(new THREE.CapsuleGeometry(0.036, 0.11, 6, 12));
  sideSwoopGeo.rotateZ(Math.PI / 2 - 0.24);
  const sideSwoop = new THREE.Mesh(sideSwoopGeo, hairMat);
  sideSwoop.position.set(0.072, 0.352, 0.062);
  sideSwoop.rotation.y = -0.25;
  sideSwoop.scale.set(1.0, 0.72, 0.82);
  headGroup.add(sideSwoop);

  // Expressive 3D Eyes (White Sclera + Dark Iris + Pupil + Bright White Catchlight)
  const scleraGeo = registry.track(new THREE.SphereGeometry(0.029, 14, 12));
  const irisGeo = registry.track(new THREE.SphereGeometry(0.0175, 12, 10));
  const pupilGeo = registry.track(new THREE.SphereGeometry(0.0095, 10, 8));
  const catchGeo = registry.track(new THREE.SphereGeometry(0.0055, 8, 8));
  const browGeo = registry.track(new THREE.TorusGeometry(0.035, 0.0062, 8, 14, Math.PI * 0.68));
  const glassRimGeo = registry.track(new THREE.TorusGeometry(0.044, 0.0046, 8, 24));
  const glassLensGeo = registry.track(new THREE.CircleGeometry(0.040, 20));
  const templeArmGeo = registry.track(new THREE.BoxGeometry(0.005, 0.006, 0.165));

  for (const side of [-1, 1] as const) {
    const ex = side * 0.062;
    const ey = 0.232;
    const ez = 0.154;

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(ex, ey, ez);
    sclera.scale.set(1.12, 0.94, 0.62);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(ex, ey, ez + 0.013);
    iris.scale.set(1.0, 1.0, 0.52);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(ex, ey, ez + 0.018);
    headGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(ex + 0.007, ey + 0.007, ez + 0.022);
    headGroup.add(catchlight);

    // Arched Eyebrow cleanly above eye
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(ex, ey + 0.032, ez + 0.008);
    brow.rotation.z = Math.PI * 0.16 - side * 0.06;
    headGroup.add(brow);

    // Thin Brushed-Titanium Glasses Rim + Ultra-Light Anti-Reflective Lens + Temple
    const rim = new THREE.Mesh(glassRimGeo, glassesRimMat);
    rim.position.set(ex, ey, ez + 0.028);
    rim.rotation.y = side * 0.08;
    headGroup.add(rim);

    const lens = new THREE.Mesh(glassLensGeo, glassesLensMat);
    lens.position.set(ex, ey, ez + 0.027);
    lens.rotation.y = side * 0.08;
    headGroup.add(lens);

    const arm = new THREE.Mesh(templeArmGeo, glassesRimMat);
    arm.position.set(side * 0.112, ey + 0.004, ez - 0.052);
    arm.rotation.y = -side * 0.12;
    headGroup.add(arm);
  }

  // Glasses Nose Bridge
  const bridgeGeo = registry.track(new THREE.BoxGeometry(0.040, 0.005, 0.005));
  const bridge = new THREE.Mesh(bridgeGeo, glassesRimMat);
  bridge.position.set(0, 0.238, 0.184);
  headGroup.add(bridge);

  // Sculpted Nose
  const noseGeo = registry.track(new THREE.CapsuleGeometry(0.011, 0.026, 6, 10));
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.194, 0.174);
  nose.rotation.x = -0.22;
  headGroup.add(nose);

  // Expressive Warm Smiling Mouth (upward arc on +Z)
  const smileGeo = registry.track(new THREE.TorusGeometry(0.036, 0.0075, 8, 18, Math.PI * 0.76));
  const smile = new THREE.Mesh(smileGeo, mouthMat);
  smile.position.set(0, 0.146, 0.160);
  smile.rotation.z = Math.PI * 1.12;
  smile.rotation.x = 0.12;
  headGroup.add(smile);

  // 4. Articulated Arms (Left Arm: Console typing & Constellation directing; Right Arm: Citation Slate)
  const upperArmGeo = registry.track(new THREE.CylinderGeometry(0.068, 0.056, 0.34, 12));
  const forearmGeo = registry.track(new THREE.CylinderGeometry(0.054, 0.044, 0.28, 12));
  const cuffGeo = registry.track(new THREE.CylinderGeometry(0.048, 0.048, 0.042, 12));
  const handGeo = registry.track(new THREE.SphereGeometry(0.048, 12, 10));

  // Left Arm (+X side, Console & Observatory side)
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.245, 0.48, 0.01);
  torsoGroup.add(leftShoulder);

  const lUpper = new THREE.Mesh(upperArmGeo, blazerMat);
  lUpper.position.set(0, -0.17, 0);
  lUpper.castShadow = true;
  leftShoulder.add(lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.34, 0);
  leftShoulder.add(leftElbow);

  const lForearm = new THREE.Mesh(forearmGeo, blazerMat);
  lForearm.position.set(0, -0.14, 0);
  leftElbow.add(lForearm);

  const lCuff = new THREE.Mesh(cuffGeo, shirtMat);
  lCuff.position.set(0, -0.28, 0);
  leftElbow.add(lCuff);

  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0, -0.33, 0.01);
  lHand.scale.set(0.85, 1.15, 0.72);
  leftElbow.add(lHand);

  // Right Arm (-X side, holding slim Archival Citation Slate Tablet)
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.245, 0.48, 0.01);
  torsoGroup.add(rightShoulder);

  const rUpper = new THREE.Mesh(upperArmGeo, blazerMat);
  rUpper.position.set(0, -0.17, 0);
  rUpper.castShadow = true;
  rightShoulder.add(rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.34, 0);
  rightShoulder.add(rightElbow);

  const rForearm = new THREE.Mesh(forearmGeo, blazerMat);
  rForearm.position.set(0, -0.14, 0);
  rightElbow.add(rForearm);

  const rCuff = new THREE.Mesh(cuffGeo, shirtMat);
  rCuff.position.set(0, -0.28, 0);
  rightElbow.add(rCuff);

  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0, -0.33, 0.01);
  rHand.scale.set(0.85, 1.15, 0.72);
  rightElbow.add(rHand);

  // Slim Glowing Archival Citation Slate Tablet held clearly visible in Right Hand
  const slateGroup = new THREE.Group();
  slateGroup.position.set(0.04, -0.34, 0.13);
  slateGroup.rotation.set(-0.22, 0.42, -0.10);
  rightElbow.add(slateGroup);

  const slateBodyGeo = registry.track(new THREE.BoxGeometry(0.24, 0.32, 0.018));
  const slateBody = new THREE.Mesh(slateBodyGeo, mats.titaniumMat);
  slateGroup.add(slateBody);

  const slateTex = createSlateScreenTexture();
  if (slateTex) registry.track(slateTex);
  const slateScreenMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: slateTex ?? undefined,
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const slateScreenGeo = registry.track(new THREE.PlaneGeometry(0.21, 0.28));
  const slateScreen = new THREE.Mesh(slateScreenGeo, slateScreenMat);
  slateScreen.position.z = 0.011;
  slateGroup.add(slateScreen);

  return {
    group,
    torsoGroup,
    headGroup,
    leftShoulder,
    leftElbow,
    rightShoulder,
    rightElbow,
    skinMat,
    slateScreenMat,
  };
}

export function buildLivingArchiveActors(
  registry: DisposableRegistry,
  mats: LivingArchiveMaterials,
): LivingArchiveActorsController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'living-archive-world';

  // =========================================================================
  // 1. Foreground Observatory Research Terrace (Grounded cleanly to y = -3.10)
  // =========================================================================
  const terraceGroup = new THREE.Group();
  terraceGroup.position.set(TERRACE_CENTER.x, 0, TERRACE_CENTER.z);
  rootGroup.add(terraceGroup);

  // Pedestal base grounded onto travertine floor (-3.10 -> -2.14)
  const terraceBaseGeo = registry.track(new THREE.CylinderGeometry(1.42, 1.56, 0.96, 36));
  applyWorldBoxUVs(terraceBaseGeo, 0.48);
  const terraceBase = new THREE.Mesh(terraceBaseGeo, mats.travertineWallMat);
  terraceBase.position.y = -2.62;
  terraceBase.receiveShadow = true;
  terraceBase.castShadow = true;
  terraceGroup.add(terraceBase);

  // Inlaid Sunlit Oak Research Deck Top (-2.14 -> -2.08)
  const terraceDeckGeo = registry.track(new THREE.CylinderGeometry(1.36, 1.40, 0.12, 36));
  applyWorldBoxUVs(terraceDeckGeo, 0.46);
  const terraceDeck = new THREE.Mesh(terraceDeckGeo, mats.oakDeckMat);
  terraceDeck.position.y = -2.14;
  terraceDeck.receiveShadow = true;
  terraceGroup.add(terraceDeck);

  // Chamfered Brushed-Brass Perimeter Bezel Ring
  const terraceTrimGeo = registry.track(new THREE.TorusGeometry(1.38, 0.036, 12, 48));
  terraceTrimGeo.rotateX(Math.PI / 2);
  const terraceTrim = new THREE.Mesh(terraceTrimGeo, mats.brassMat);
  terraceTrim.position.y = -2.085;
  terraceGroup.add(terraceTrim);

  // Reactive Perimeter Phase Accent Strip (emissive only, ZERO PointLights)
  const accentStripMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.0,
      roughness: 0.25,
      metalness: 0.4,
    }),
  );
  const accentStripGeo = registry.track(new THREE.TorusGeometry(1.46, 0.016, 8, 48));
  accentStripGeo.rotateX(Math.PI / 2);
  const accentStrip = new THREE.Mesh(accentStripGeo, accentStripMat);
  accentStrip.position.y = -2.20;
  terraceGroup.add(accentStrip);

  // 2 Sculpted Travertine-and-Brass Access Steps descending to floor (-3.10)
  const step1Geo = registry.track(new THREE.CylinderGeometry(1.68, 1.74, 0.34, 24, 1, false, Math.PI * 0.72, Math.PI * 0.56));
  const step1 = new THREE.Mesh(step1Geo, mats.travertineWallMat);
  step1.position.y = -2.62;
  step1.receiveShadow = true;
  terraceGroup.add(step1);

  const step2Geo = registry.track(new THREE.CylinderGeometry(1.94, 2.00, 0.32, 24, 1, false, Math.PI * 0.72, Math.PI * 0.56));
  const step2 = new THREE.Mesh(step2Geo, mats.travertineWallMat);
  step2.position.y = -2.94;
  step2.receiveShadow = true;
  terraceGroup.add(step2);

  // Contact shadow disc grounding the Research Terrace onto the travertine floor
  const contactTex = registry.track(createContactShadowTexture(128));
  const terraceShadowGeo = registry.track(new THREE.PlaneGeometry(4.6, 4.6));
  terraceShadowGeo.rotateX(-Math.PI / 2);
  const terraceShadow = new THREE.Mesh(
    terraceShadowGeo,
    registry.track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.68,
      }),
    ),
  );
  terraceShadow.position.y = -3.09;
  terraceGroup.add(terraceShadow);

  // =========================================================================
  // 2. Sculpted 3D Knowledge Architect ("Kien Truc Su Tri Thuc AI")
  // =========================================================================
  const architect = buildKnowledgeArchitect(registry, mats);
  rootGroup.add(architect.group);

  // =========================================================================
  // 3. Illuminated Vector Query & Citation Console + Hallucination-Zero Seal
  // =========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.position.copy(CONSOLE_WORLD);
  consoleGroup.rotation.y = -0.14;
  rootGroup.add(consoleGroup);

  const consoleBaseGeo = registry.track(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 24));
  const consoleBase = new THREE.Mesh(consoleBaseGeo, mats.brassMat);
  consoleBase.position.y = 0.04;
  consoleGroup.add(consoleBase);

  const consolePedGeo = registry.track(new THREE.CylinderGeometry(0.12, 0.18, 0.90, 16));
  const consolePed = new THREE.Mesh(consolePedGeo, mats.walnutSlatMat);
  consolePed.position.y = 0.50;
  consolePed.castShadow = true;
  consoleGroup.add(consolePed);

  const consoleCollarGeo = registry.track(new THREE.CylinderGeometry(0.17, 0.14, 0.08, 18));
  const consoleCollar = new THREE.Mesh(consoleCollarGeo, mats.titaniumMat);
  consoleCollar.position.y = 0.94;
  consoleGroup.add(consoleCollar);

  // Tilted Console Desk Housing
  const deskTiltGroup = new THREE.Group();
  deskTiltGroup.position.set(0, 1.02, 0);
  deskTiltGroup.rotation.x = 0.42; // faces slightly toward Architect & viewer camera
  consoleGroup.add(deskTiltGroup);

  const deskChassisGeo = registry.track(new THREE.BoxGeometry(0.88, 0.075, 0.50));
  const deskChassis = new THREE.Mesh(deskChassisGeo, mats.titaniumMat);
  deskChassis.castShadow = true;
  deskTiltGroup.add(deskChassis);

  const deskTrimGeo = registry.track(new THREE.BoxGeometry(0.92, 0.032, 0.54));
  const deskTrim = new THREE.Mesh(deskTrimGeo, mats.brassMat);
  deskTrim.position.y = -0.02;
  deskTiltGroup.add(deskTrim);

  // Illuminated High-Contrast CanvasTexture Vector Query Screen
  const screenTex = createConsoleScreenTexture();
  if (screenTex) registry.track(screenTex);
  const consoleScreenMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: screenTex ?? undefined,
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveMap: screenTex ?? undefined,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.12,
    }),
  );
  const screenGeo = registry.track(new THREE.PlaneGeometry(0.80, 0.40));
  screenGeo.rotateX(-Math.PI / 2);
  const screenMesh = new THREE.Mesh(screenGeo, consoleScreenMat);
  screenMesh.position.set(0, 0.041, -0.01);
  deskTiltGroup.add(screenMesh);

  // Tactile illuminated key strip along front edge of desk
  const keyStripMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      roughness: 0.24,
      metalness: 0.35,
    }),
  );
  const keyStripGeo = registry.track(new THREE.BoxGeometry(0.68, 0.012, 0.045));
  const keyStrip = new THREE.Mesh(keyStripGeo, keyStripMat);
  keyStrip.position.set(0, 0.042, 0.21);
  deskTiltGroup.add(keyStrip);

  // Floating Emitter Halo Ring right above Console
  const emitterRingMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.5,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const emitterRingGeo = registry.track(new THREE.TorusGeometry(0.24, 0.015, 10, 32));
  emitterRingGeo.rotateX(Math.PI / 2);
  const emitterRing = new THREE.Mesh(emitterRingGeo, emitterRingMat);
  emitterRing.position.set(0, 1.24, 0);
  consoleGroup.add(emitterRing);

  // Radiant Hallucination-Zero Citation Seal floating above Console (blooms in Phase 4)
  const sealGroup = new THREE.Group();
  sealGroup.position.set(0, 1.66, 0);
  sealGroup.rotation.y = 0.42;
  consoleGroup.add(sealGroup);

  const sealOuterMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.82,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const sealInnerMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const sealDiscMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const sealOuterRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.36, 0.022, 10, 6)), // Hexagonal golden citation seal
    sealOuterMat,
  );
  const sealInnerRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.25, 0.016, 10, 32)),
    sealInnerMat,
  );
  const sealShieldDisc = new THREE.Mesh(
    registry.track(new THREE.CircleGeometry(0.24, 6)),
    sealDiscMat,
  );
  const sealCorePrism = new THREE.Mesh(
    registry.track(new THREE.OctahedronGeometry(0.095, 0)),
    sealInnerMat,
  );
  sealGroup.add(sealOuterRing, sealInnerRing, sealShieldDisc, sealCorePrism);

  // =========================================================================
  // 4. Query Vector Orb (Phase 1 Launch Actor from Console -> HNSW Top Gate)
  // =========================================================================
  const queryOrbGroup = new THREE.Group();
  queryOrbGroup.position.copy(CONSOLE_EMITTER_WORLD);
  rootGroup.add(queryOrbGroup);

  const queryOrbCoreMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 1.5,
      roughness: 0.16,
      metalness: 0.35,
    }),
  );
  const queryOrbHaloMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  const queryOrbCore = new THREE.Mesh(
    registry.track(new THREE.IcosahedronGeometry(0.145, 1)),
    queryOrbCoreMat,
  );
  const queryOrbRingA = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.23, 0.014, 8, 28)),
    mats.brassMat,
  );
  const queryOrbRingB = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.29, 0.010, 8, 28)),
    queryOrbCoreMat,
  );
  queryOrbRingB.rotation.x = Math.PI * 0.45;
  const queryOrbAura = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.26, 14, 12)),
    queryOrbHaloMat,
  );
  queryOrbGroup.add(queryOrbCore, queryOrbRingA, queryOrbRingB, queryOrbAura);

  // =========================================================================
  // 5. Autonomous Semantic Retriever Probe (Sleek Brass & Cyan Floating Drone)
  // =========================================================================
  const probeGroup = new THREE.Group();
  probeGroup.position.copy(PROBE_STANDBY_WORLD);
  probeGroup.scale.setScalar(1.22);
  rootGroup.add(probeGroup);

  const probeProfile = [
    new THREE.Vector2(0.005, -0.18),
    new THREE.Vector2(0.12, -0.14),
    new THREE.Vector2(0.22, -0.04),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.17, 0.12),
    new THREE.Vector2(0.08, 0.17),
    new THREE.Vector2(0.005, 0.19),
  ];
  const probeHullGeo = registry.track(new THREE.LatheGeometry(probeProfile, 24));
  const probeHull = new THREE.Mesh(probeHullGeo, mats.brassMat);
  probeHull.castShadow = true;
  probeGroup.add(probeHull);

  // 3 Aerodynamic Titanium Stabilizer Fins
  const finGeo = registry.track(new THREE.BoxGeometry(0.022, 0.09, 0.24));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const fin = new THREE.Mesh(finGeo, mats.titaniumMat);
    fin.position.set(Math.sin(a) * 0.23, 0.02, Math.cos(a) * 0.23);
    fin.rotation.y = a;
    probeGroup.add(fin);
  }

  const probeEyeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#22d3ee',
      emissiveIntensity: 1.65,
      roughness: 0.14,
      metalness: 0.25,
    }),
  );
  const probeNoseEye = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.085, 16, 12)),
    probeEyeMat,
  );
  probeNoseEye.position.set(0, 0.01, 0.19);
  probeGroup.add(probeNoseEye);

  const probeVentralCore = new THREE.Mesh(
    registry.track(new THREE.CylinderGeometry(0.09, 0.04, 0.08, 16)),
    probeEyeMat,
  );
  probeVentralCore.position.set(0, -0.16, 0);
  probeGroup.add(probeVentralCore);

  const probeGyroA = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.32, 0.016, 10, 32)),
    probeEyeMat,
  );
  probeGyroA.rotation.x = Math.PI * 0.5;
  const probeGyroB = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.41, 0.011, 8, 32)),
    mats.brassMat,
  );
  probeGyroB.rotation.x = Math.PI * 0.36;
  probeGroup.add(probeGyroA, probeGyroB);

  // =========================================================================
  // 6. Pre-Allocated Cosine-Similarity Retrieval Beams (Probe -> Top-4 Nodes)
  // =========================================================================
  const MAX_COSINE_BEAMS = 4;
  const beamUnitGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.032, 1.0, 8, 1, true));
  const cosineBeamCyanMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const cosineBeamAmberMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const cosineBeams: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_COSINE_BEAMS; i++) {
    const beam = new THREE.Mesh(beamUnitGeo, i % 2 === 0 ? cosineBeamCyanMat : cosineBeamAmberMat);
    beam.renderOrder = 11;
    beam.visible = false;
    rootGroup.add(beam);
    cosineBeams.push(beam);
  }

  // =========================================================================
  // 7. Pre-Allocated Verified Citation Beacon Pillars & Cross-Encoder Halos (Top-3)
  // =========================================================================
  const MAX_TOP_CITATIONS = 3;
  const pillarGeo = registry.track(new THREE.CylinderGeometry(0.15, 0.22, 1.0, 16, 1, true));
  const pillarBaseRingGeo = registry.track(new THREE.RingGeometry(0.19, 0.27, 24));
  pillarBaseRingGeo.rotateX(-Math.PI / 2);

  const pillarMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const pillarRingMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const rerankOuterMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.65,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const rerankInnerMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );

  const rerankOuterGeo = registry.track(new THREE.TorusGeometry(0.54, 0.024, 10, 36));
  const rerankInnerGeo = registry.track(new THREE.TorusGeometry(0.39, 0.015, 8, 32));
  const caliperTickGeo = registry.track(new THREE.BoxGeometry(0.032, 0.032, 0.14));

  const citationPillars: THREE.Mesh[] = [];
  const citationBaseRings: THREE.Mesh[] = [];
  const rerankHaloGroups: THREE.Group[] = [];

  for (let i = 0; i < MAX_TOP_CITATIONS; i++) {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.renderOrder = 8;
    pillar.visible = false;
    rootGroup.add(pillar);
    citationPillars.push(pillar);

    const baseRing = new THREE.Mesh(pillarBaseRingGeo, pillarRingMat);
    baseRing.visible = false;
    rootGroup.add(baseRing);
    citationBaseRings.push(baseRing);

    const haloGroup = new THREE.Group();
    haloGroup.visible = false;
    const outer = new THREE.Mesh(rerankOuterGeo, rerankOuterMat);
    outer.rotation.x = Math.PI * 0.5;
    const inner = new THREE.Mesh(rerankInnerGeo, rerankInnerMat);
    inner.rotation.x = Math.PI * 0.36;
    haloGroup.add(outer, inner);

    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(caliperTickGeo, rerankOuterMat);
      tick.position.set(Math.sin(a) * 0.54, 0, Math.cos(a) * 0.54);
      tick.rotation.y = a;
      haloGroup.add(tick);
    }
    rootGroup.add(haloGroup);
    rerankHaloGroups.push(haloGroup);
  }

  // =========================================================================
  // 8. Dynamic Arc Tubes (Launch Ribbon, HNSW Hop Trail & Emerald Citation Return)
  //    Rebuilt ONLY inside syncTargets() — NEVER inside update()!
  // =========================================================================
  const dynamicArcGroup = new THREE.Group();
  rootGroup.add(dynamicArcGroup);

  const launchArcMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  const hopTrailMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  const citationReturnMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );

  // Traveling verified data packets gliding along the Emerald Citation Return curves
  const packetGeo = registry.track(new THREE.OctahedronGeometry(0.088, 0));
  const packetMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#a7f3d0',
      emissive: '#34d399',
      emissiveIntensity: 1.55,
      roughness: 0.15,
      metalness: 0.3,
    }),
  );
  const returnPackets: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_TOP_CITATIONS * 2; i++) {
    const pkt = new THREE.Mesh(packetGeo, packetMat);
    pkt.visible = false;
    rootGroup.add(pkt);
    returnPackets.push(pkt);
  }

  // Mutable live target storage (pre-allocated, ZERO per-frame allocations)
  const queryAnchorPos = new THREE.Vector3(0, 2.52, 0);
  const launchArcMid = new THREE.Vector3(-1.45, 2.65, 2.15);
  const hopWaypoints: THREE.Vector3[] = [
    PROBE_STANDBY_WORLD.clone(),
    new THREE.Vector3(-0.6, 1.38, 0.45),
    new THREE.Vector3(0.65, 0.25, -0.35),
    new THREE.Vector3(-0.75, -0.95, 0.85),
  ];
  const topCandidates: THREE.Vector3[] = [
    new THREE.Vector3(-0.55, 1.32, 0.42),
    new THREE.Vector3(0.85, 0.28, -0.45),
    new THREE.Vector3(-0.95, -0.82, 0.72),
    new THREE.Vector3(1.15, -0.92, 0.65),
  ];
  const returnCurveMids: THREE.Vector3[] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];

  let launchArcMesh: THREE.Mesh | null = null;
  let hopTrailMesh: THREE.Mesh | null = null;
  const citationReturnMeshes: THREE.Mesh[] = [];
  let currentCutaway = false;
  let hasInitializedPose = false;
  let lastPhaseId: ArchiveChoreographyFrame['phase'] | null = null;

  // Scratch objects strictly pre-allocated outside update()
  const scratchA = new THREE.Vector3();
  const scratchB = new THREE.Vector3();
  const scratchMid = new THREE.Vector3();
  const scratchDir = new THREE.Vector3();
  const scratchQuat = new THREE.Quaternion();
  const scratchColor = new THREE.Color();

  const clearDynamicArcs = () => {
    launchArcMesh = null;
    hopTrailMesh = null;
    citationReturnMeshes.length = 0;
    while (dynamicArcGroup.children.length > 0) {
      const child = dynamicArcGroup.children[0];
      dynamicArcGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
  };

  const syncTargets: LivingArchiveActorsController['syncTargets'] = ({
    queryAnchorWorld,
    hopWaypoints: incomingHops,
    topCandidateWorlds,
    isObsidian,
    cutawayEnabled,
  }) => {
    currentCutaway = cutawayEnabled;
    queryAnchorPos.copy(queryAnchorWorld);
    launchArcMid
      .copy(CONSOLE_EMITTER_WORLD)
      .lerp(queryAnchorPos, 0.5)
      .add(scratchA.set(-0.25, 1.55, 0.55));

    // Skin warmth subtle boost in Obsidian nocturne so Architect face stays crisp & radiant
    architect.skinMat.emissiveIntensity = isObsidian ? 0.18 : 0.04;

    // Populate live waypoints (Console launch -> L2 -> L1 -> L0, offset cleanly forward for clear sightline)
    hopWaypoints[0].copy(PROBE_STANDBY_WORLD);
    for (let i = 1; i < hopWaypoints.length; i++) {
      const src = incomingHops[i - 1] ?? topCandidateWorlds[i - 1];
      if (src) {
        hopWaypoints[i].copy(src);
        hopWaypoints[i].y += 0.42;
        hopWaypoints[i].z += 0.62;
        hopWaypoints[i].x += i === 1 ? 0.45 : -0.25;
      }
    }

    for (let i = 0; i < topCandidates.length; i++) {
      const src = topCandidateWorlds[i];
      if (src) topCandidates[i].copy(src);
    }

    clearDynamicArcs();

    // A. Phase 1 Launch Arc Ribbon (Console Emitter -> HNSW Top Gate)
    const launchCurve = new THREE.QuadraticBezierCurve3(
      CONSOLE_EMITTER_WORLD.clone(),
      launchArcMid.clone(),
      queryAnchorPos.clone(),
    );
    launchArcMesh = new THREE.Mesh(
      new THREE.TubeGeometry(launchCurve, 28, 0.022, 8, false),
      launchArcMat,
    );
    launchArcMesh.renderOrder = 10;
    dynamicArcGroup.add(launchArcMesh);

    // B. Phase 2 Multi-Hop Layer Trail (L2 -> L1 -> L0 spline)
    const hopCurve = new THREE.CatmullRomCurve3(hopWaypoints.map((p) => p.clone()));
    hopTrailMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hopCurve, 36, 0.024, 8, false),
      hopTrailMat,
    );
    hopTrailMesh.renderOrder = 10;
    dynamicArcGroup.add(hopTrailMesh);

    // C. Phase 4 Emerald Grounding Return Beams (Top-3 crystals -> Architect Console Emitter)
    const count = Math.min(MAX_TOP_CITATIONS, topCandidates.length);
    for (let i = 0; i < count; i++) {
      const start = topCandidates[i];
      const mid = returnCurveMids[i];
      mid.copy(start).lerp(CONSOLE_EMITTER_WORLD, 0.5);
      mid.y = Math.max(start.y, CONSOLE_EMITTER_WORLD.y) + 0.72 + i * 0.24;
      mid.z += 0.55 + i * 0.14;

      const retCurve = new THREE.QuadraticBezierCurve3(
        start.clone(),
        mid.clone(),
        CONSOLE_EMITTER_WORLD.clone(),
      );
      const retMesh = new THREE.Mesh(
        new THREE.TubeGeometry(retCurve, 26, i === 0 ? 0.036 : 0.024, 8, false),
        citationReturnMat,
      );
      retMesh.renderOrder = 11;
      dynamicArcGroup.add(retMesh);
      citationReturnMeshes.push(retMesh);
    }
  };

  // Helper: orient a unit cylinder cleanly from point A to point B (ZERO allocations)
  const orientBeam = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, thickness: number) => {
    scratchDir.subVectors(to, from);
    const len = scratchDir.length();
    if (len < 0.05) {
      mesh.visible = false;
      return;
    }
    scratchMid.copy(from).addScaledVector(scratchDir, 0.5);
    scratchDir.divideScalar(len);
    scratchQuat.setFromUnitVectors(UP_AXIS, scratchDir);
    mesh.position.copy(scratchMid);
    mesh.quaternion.copy(scratchQuat);
    mesh.scale.set(thickness, len, thickness);
    mesh.visible = true;
  };

  // Sample piecewise linear-smoothed position along hopWaypoints (ZERO allocations)
  const sampleHopPath = (uRaw: number, out: THREE.Vector3): THREE.Vector3 => {
    const segCount = hopWaypoints.length - 1;
    const u = Math.max(0, Math.min(1, uRaw)) * segCount;
    const idx = Math.min(segCount - 1, Math.floor(u));
    const localT = u - idx;
    const smoothT = localT * localT * (3 - 2 * localT);
    out.lerpVectors(hopWaypoints[idx], hopWaypoints[idx + 1], smoothT);
    // Gentle vertical hover arc between layers
    out.y += Math.sin(localT * Math.PI) * 0.24;
    return out;
  };

  const update: LivingArchiveActorsController['update'] = (
    dt,
    elapsedSec,
    paused,
    frame,
  ) => {
    const t = paused ? 0 : elapsedSec;
    const phaseChanged = lastPhaseId !== null && lastPhaseId !== frame.phase;
    lastPhaseId = frame.phase;
    const snapNow = !hasInitializedPose;
    hasInitializedPose = true;
    const lerpRate = snapNow ? 1.0 : 1 - Math.exp(-(phaseChanged ? 18.0 : 11.0) * Math.max(0.016, dt));

    // 1. Living Knowledge Architect subtle breathing, typing, directing & facial gaze
    const breath = Math.sin(t * 2.1) * 0.012;
    architect.torsoGroup.position.y = 0.98 + breath;
    architect.torsoGroup.rotation.x = 0.03 + frame.architectTypingIntensity * 0.06;

    architect.headGroup.rotation.y += (frame.architectHeadYaw - architect.headGroup.rotation.y) * lerpRate;
    architect.headGroup.rotation.x += (-frame.architectHeadPitch - architect.headGroup.rotation.x) * lerpRate;
    architect.headGroup.rotation.z = Math.sin(t * 1.35) * 0.035;

    // Left Arm (+X, console & observatory side): smoothly blends console typing <-> expressive HNSW conducting gesture
    const typeBob = Math.sin(t * 9.5) * 0.055 * frame.architectTypingIntensity;
    const gestureLift = frame.architectGestureIntensity;
    const isDirecting = frame.phase === 'hnsw-hop' || frame.phase === 'rerank-cross';
    const targetLeftShoulderX = isDirecting
      ? -0.35 - gestureLift * 0.48
      : -0.62 - gestureLift * 0.22 + typeBob;
    const targetLeftShoulderZ = isDirecting
      ? 0.24 + gestureLift * 0.96
      : 0.16 + gestureLift * 0.36;
    const targetLeftElbowX = isDirecting
      ? -0.28 - (1 - gestureLift) * 0.35
      : -0.94 + gestureLift * 0.34 - typeBob * 0.8;

    architect.leftShoulder.rotation.x += (targetLeftShoulderX - architect.leftShoulder.rotation.x) * lerpRate;
    architect.leftShoulder.rotation.z += (targetLeftShoulderZ - architect.leftShoulder.rotation.z) * lerpRate;
    architect.leftElbow.rotation.x += (targetLeftElbowX - architect.leftElbow.rotation.x) * lerpRate;

    // Right Arm (-X, holding glowing Citation Slate cleanly angled toward Architect & viewer)
    const targetRightShoulderX = -0.46 - frame.citationReturnStrength * 0.16;
    const targetRightShoulderZ = -0.14;
    const targetRightElbowX = -1.06 + Math.sin(t * 1.8) * 0.04;
    architect.rightShoulder.rotation.x += (targetRightShoulderX - architect.rightShoulder.rotation.x) * lerpRate;
    architect.rightShoulder.rotation.z += (targetRightShoulderZ - architect.rightShoulder.rotation.z) * lerpRate;
    architect.rightElbow.rotation.x += (targetRightElbowX - architect.rightElbow.rotation.x) * lerpRate;

    // 2. Reactive Console Glow, Accent Ring & Hallucination-Zero Citation Seal
    scratchColor.set(frame.consoleGlowHex);
    accentStripMat.color.copy(scratchColor);
    accentStripMat.emissive.copy(scratchColor);
    accentStripMat.emissiveIntensity = 0.8 + 0.4 * Math.sin(t * 3.2);

    consoleScreenMat.emissive.copy(scratchColor);
    consoleScreenMat.emissiveIntensity = 0.78 + 0.28 * Math.sin(t * 2.8);
    keyStripMat.emissive.copy(scratchColor);
    architect.slateScreenMat.emissive.copy(scratchColor);

    emitterRingMat.color.copy(scratchColor);
    emitterRingMat.emissive.copy(scratchColor);
    emitterRing.rotation.z = t * 1.1;
    emitterRing.scale.setScalar(0.95 + 0.08 * Math.sin(t * 3.6));

    const sealS = frame.hallucinationSealStrength;
    sealGroup.visible = sealS > 0.06 && !currentCutaway;
    if (sealGroup.visible) {
      const sScale = 0.42 + sealS * 0.72;
      sealGroup.scale.setScalar(sScale);
      sealGroup.position.y = 1.62 + Math.sin(t * 2.4) * 0.05;
      sealOuterRing.rotation.z = t * 0.72;
      sealInnerRing.rotation.z = -t * 1.15;
      sealCorePrism.rotation.y = t * 1.4;
      sealCorePrism.rotation.x = t * 0.65;
      sealOuterMat.opacity = 0.25 + sealS * 0.72;
      sealInnerMat.opacity = 0.22 + sealS * 0.75;
      sealDiscMat.opacity = 0.06 + sealS * 0.26;
    }

    // 3. Phase 1 Query Vector Orb Launch along Console -> HNSW Top Gate
    const showOrb = frame.queryOrbVisible && !currentCutaway;
    queryOrbGroup.visible = showOrb;
    if (launchArcMesh) {
      launchArcMesh.visible = frame.phase === 'query-embed' && !currentCutaway;
      launchArcMat.opacity = 0.28 + 0.36 * Math.sin(t * 3.5);
    }
    if (showOrb) {
      evalQuadBezier(
        CONSOLE_EMITTER_WORLD,
        launchArcMid,
        queryAnchorPos,
        frame.queryOrbProgress,
        scratchA,
      );
      queryOrbGroup.position.copy(scratchA);
      queryOrbCore.rotation.y = t * 1.8;
      queryOrbRingA.rotation.z = t * 2.2;
      queryOrbRingA.rotation.x = t * 0.9;
      queryOrbRingB.rotation.y = -t * 1.9;
      const orbScale = 0.88 + 0.18 * Math.sin(t * 4.5);
      queryOrbGroup.scale.setScalar(orbScale);
    }

    // 4. Phase 2 Autonomous Semantic Retriever Probe & Cosine-Similarity Beams
    probeGroup.visible = !currentCutaway;
    if (!currentCutaway) {
      sampleHopPath(frame.probeHopProgress, scratchA);
      // Add subtle smooth micro-orbit in rerank & cited phases so probe stays alive
      if (frame.phase === 'rerank-cross') {
        scratchA.x += Math.cos(t * 1.4) * 0.55;
        scratchA.z += Math.sin(t * 1.4) * 0.55;
        scratchA.y += 0.38 + Math.sin(t * 2.2) * 0.08;
      } else if (frame.phase === 'cited-answer') {
        scratchA.set(
          CONSOLE_EMITTER_WORLD.x + 0.58 + Math.cos(t * 1.2) * 0.16,
          CONSOLE_EMITTER_WORLD.y + 0.96 + Math.sin(t * 2.0) * 0.08,
          CONSOLE_EMITTER_WORLD.z - 0.35 + Math.sin(t * 1.2) * 0.16,
        );
      } else {
        scratchA.y += Math.sin(t * 3.0) * 0.06;
      }

      // Smoothly move probe and face travel/target direction
      scratchB.subVectors(scratchA, probeGroup.position);
      probeGroup.position.lerp(scratchA, Math.min(1, lerpRate * 1.35));
      if (scratchB.lengthSq() > 0.0002) {
        const targetYaw = Math.atan2(scratchB.x, scratchB.z);
        probeGroup.rotation.y = targetYaw;
      } else {
        probeGroup.rotation.y = Math.atan2(
          topCandidates[0].x - probeGroup.position.x,
          topCandidates[0].z - probeGroup.position.z,
        );
      }
      probeGyroA.rotation.z = t * (2.4 + frame.probeActiveIntensity * 2.2);
      probeGyroB.rotation.y = -t * (1.8 + frame.probeActiveIntensity * 1.6);
      probeEyeMat.emissiveIntensity = 1.1 + frame.probeActiveIntensity * 0.85;
    }

    if (hopTrailMesh) {
      hopTrailMesh.visible = frame.cosineBeamStrength > 0.32 && !currentCutaway;
      hopTrailMat.opacity = 0.25 + frame.cosineBeamStrength * 0.55;
    }

    // Cosine-Similarity Retrieval Beams firing from Probe -> Top-K candidate crystals
    const showBeams = frame.cosineBeamStrength > 0.18 && !currentCutaway;
    cosineBeamCyanMat.opacity = 0.24 + frame.cosineBeamStrength * 0.68;
    cosineBeamAmberMat.opacity = 0.20 + frame.cosineBeamStrength * 0.62;
    for (let i = 0; i < cosineBeams.length; i++) {
      const beam = cosineBeams[i];
      if (!showBeams || i >= topCandidates.length) {
        beam.visible = false;
        continue;
      }
      const pulse = 0.78 + 0.32 * Math.sin(t * 5.2 - i * 1.1);
      orientBeam(beam, probeGroup.position, topCandidates[i], pulse);
    }

    // 5. Verified Citation Beacon Pillars & Phase 3 Cross-Encoder Amber Rerank Halos
    const pillarStrength = Math.max(
      frame.cosineBeamStrength * 0.7,
      frame.rerankHaloStrength,
      frame.citationReturnStrength,
    );
    const showPillars = pillarStrength > 0.22 && !currentCutaway;
    if (frame.phase === 'cited-answer') {
      pillarMat.color.set('#10b981');
      pillarRingMat.color.set('#34d399');
    } else if (frame.phase === 'rerank-cross') {
      pillarMat.color.set('#f59e0b');
      pillarRingMat.color.set('#fde68a');
    } else {
      pillarMat.color.set('#22d3ee');
      pillarRingMat.color.set('#38bdf8');
    }
    pillarMat.opacity = 0.10 + pillarStrength * 0.24;
    pillarRingMat.opacity = 0.25 + pillarStrength * 0.62;

    const showRerank = frame.rerankHaloStrength > 0.14 && !currentCutaway;
    rerankOuterMat.opacity = 0.20 + frame.rerankHaloStrength * 0.78;
    rerankInnerMat.opacity = 0.18 + frame.rerankHaloStrength * 0.72;

    for (let i = 0; i < MAX_TOP_CITATIONS; i++) {
      const target = topCandidates[i];
      const pillar = citationPillars[i];
      const baseRing = citationBaseRings[i];
      const halo = rerankHaloGroups[i];

      if (!target || !showPillars) {
        pillar.visible = false;
        baseRing.visible = false;
      } else {
        const bottomY = -1.94;
        const height = Math.max(0.45, target.y + 0.32 - bottomY);
        pillar.position.set(target.x, bottomY + height * 0.5, target.z);
        pillar.scale.set(1.0 - i * 0.12, height, 1.0 - i * 0.12);
        pillar.visible = true;

        baseRing.position.set(target.x, bottomY + 0.015, target.z);
        const rPulse = 0.92 + 0.14 * Math.sin(t * 3.4 - i);
        baseRing.scale.setScalar(rPulse);
        baseRing.visible = true;
      }

      if (!target || !showRerank) {
        halo.visible = false;
      } else {
        halo.visible = true;
        halo.position.copy(target);
        const hScale = 0.65 + frame.rerankHaloStrength * (0.48 - i * 0.06);
        halo.scale.setScalar(hScale);
        halo.rotation.y = t * (i % 2 === 0 ? 1.15 : -0.95);
        halo.children[1].rotation.z = -t * 1.45;
      }
    }

    // 6. Phase 4 Emerald Grounding Return Beams & Traveling Verification Packets
    const retStr = frame.citationReturnStrength;
    const showReturn = retStr > 0.12 && !currentCutaway;
    citationReturnMat.opacity = 0.18 + retStr * 0.74;
    for (let i = 0; i < citationReturnMeshes.length; i++) {
      citationReturnMeshes[i].visible = showReturn;
    }

    for (let i = 0; i < returnPackets.length; i++) {
      const pkt = returnPackets[i];
      const curveIdx = i % MAX_TOP_CITATIONS;
      if (!showReturn || curveIdx >= topCandidates.length) {
        pkt.visible = false;
        continue;
      }
      const u = ((t * 0.58 + (i >= MAX_TOP_CITATIONS ? 0.5 : 0) + curveIdx * 0.23) % 1 + 1) % 1;
      evalQuadBezier(
        topCandidates[curveIdx],
        returnCurveMids[curveIdx],
        CONSOLE_EMITTER_WORLD,
        u,
        scratchA,
      );
      pkt.position.copy(scratchA);
      pkt.rotation.y = t * 2.8;
      pkt.rotation.x = t * 1.6;
      pkt.scale.setScalar(0.65 + retStr * 0.55);
      pkt.visible = true;
    }
  };

  return {
    rootGroup,
    syncTargets,
    update,
    dispose: () => {
      clearDynamicArcs();
    },
  };
}
