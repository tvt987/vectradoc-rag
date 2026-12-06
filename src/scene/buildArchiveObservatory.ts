import * as THREE from 'three';
import {
  ClinicalDaylightPMREM,
  ObsidianLabPMREM,
  SectionPlaneController,
  applyWorldBoxUVs,
  createAirlockGateShockwaveMaterial,
  createArchitecturalWoodPbr,
  createBrushedMetalPbr,
  createContactShadowTexture,
  createFacetedCrystalGeometry,
  createHnswStrataGlassMaterial,
  createItalianTravertinePbr,
  createOpticalBreadboardPbr,
  createQueryBeaconFinialGeometry,
  createRrfBeamFlowMaterial,
  createSectionCutawayMaterial,
  createVolumetricFieldMaterial,
  type DisposableRegistry,
  type PbrTextureStack,
  type RenderTier,
} from '../graphics';
import {
  createArchiveDirectorState,
  evaluateArchiveChoreography,
  type ArchiveChoreographyFrame,
} from '../engines/archiveActivityDirector';
import { buildLivingArchiveActors } from './livingArchiveActors';
import type { NebulaChunkNode, NebulaSceneSnapshot, SemanticClusterId } from '../types/rag';

export type ObservatoryLightingMode = 'daylight' | 'obsidian';
export type ObservatoryCameraPreset = 'hero' | 'query-dive' | 'top-manifold' | 'cutaway';

export interface ObservatoryCameraTarget {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export const OBSERVATORY_CAMERA_PRESETS: Readonly<Record<ObservatoryCameraPreset, ObservatoryCameraTarget>> = {
  hero: { position: [-0.28, 3.20, 12.65], target: [-0.45, -0.28, 0.25] },
  'query-dive': { position: [2.8, 2.75, 6.4], target: [-0.35, 0.55, 0.45] },
  'top-manifold': { position: [0.1, 10.6, 4.4], target: [0.0, -0.3, 0.0] },
  cutaway: { position: [0.45, 0.92, 4.85], target: [0.0, -2.18, 0.0] },
};

// High-contrast archival jewel colors readable in BOTH Espresso-Obsidian DARK #4 & Daylight Gallery
export const CLUSTER_CRYSTAL_HEX: Readonly<Record<SemanticClusterId, { daylight: string; obsidian: string }>> = {
  architecture: { daylight: '#1d4ed8', obsidian: '#e6b44c' },
  finance: { daylight: '#b45309', obsidian: '#de6b35' },
  security: { daylight: '#047857', obsidian: '#34d399' },
  governance: { daylight: '#6d28d9', obsidian: '#c084fc' },
  adversarial: { daylight: '#be123c', obsidian: '#f43f5e' },
};

const HNSW_TIER_Y = [-1.30, -0.15, 1.00, 2.10] as const;
const HNSW_TIER_R = [3.65, 3.10, 2.45, 1.65] as const;

export interface MappedNodeInstance {
  readonly node: NebulaChunkNode;
  readonly worldPos: THREE.Vector3;
  readonly tier: 0 | 1 | 2;
  readonly scale: number;
}

export interface ArchiveObservatoryController {
  readonly scene: THREE.Scene;
  readonly hitInstancedMesh: THREE.InstancedMesh;
  readonly poisonHitMesh: THREE.Mesh;
  readonly sectionController: SectionPlaneController;
  readonly getMappedNodes: () => readonly MappedNodeInstance[];
  readonly syncState: (params: {
    snapshot: NebulaSceneSnapshot;
    lightingMode: ObservatoryLightingMode;
    cutawayEnabled: boolean;
    showHnswLayers: boolean;
    enableReranker: boolean;
    selectedNodeId: string | null;
  }) => void;
  readonly updateFrame: (
    dt: number,
    elapsedSec: number,
    paused: boolean,
    choreography?: ArchiveChoreographyFrame,
  ) => void;
  readonly dispose: () => void;
}

function mapNodeToObservatoryPosition(
  node: NebulaChunkNode,
  enableReranker: boolean,
): { pos: THREE.Vector3; tier: 0 | 1 | 2 } {
  // Normalize engine coordinates cleanly into the sculpted 3.3m archival radius
  const nx = Math.max(-3.1, Math.min(3.1, node.position.x * 0.44));
  const nz = Math.max(-3.1, Math.min(3.1, node.position.z * 0.44));

  if (node.isPoison) {
    return { pos: new THREE.Vector3(2.15, 0.36, 1.35), tier: 1 };
  }

  let tier: 0 | 1 | 2 = 0;
  if (node.isEntryPoint || node.rank === 1) {
    tier = 2;
  } else if (node.hnswLayer === 1 || (node.rank !== null && node.rank <= 3)) {
    tier = 1;
  }

  const baseY = HNSW_TIER_Y[tier] + 0.24;
  // Cross-Encoder Reranking visibly elevates Top-K winning citations
  const rerankLift =
    enableReranker && node.rank !== null && !node.quarantined
      ? (6 - Math.min(5, node.rank)) * 0.085
      : 0;
  const microJitter = ((node.chunk.chunkIndex % 5) - 2) * 0.032;

  // Compress radius gently on upper tiers so crystals stay inside their engraved glass plate
  const radialScale = tier === 2 ? 0.56 : tier === 1 ? 0.78 : 0.94;
  return {
    pos: new THREE.Vector3(nx * radialScale, baseY + rerankLift + microJitter, nz * radialScale),
    tier,
  };
}

export function buildArchiveObservatory(
  renderer: THREE.WebGLRenderer,
  registry: DisposableRegistry,
  renderTier: RenderTier,
): ArchiveObservatoryController {
  const scene = new THREE.Scene();
  const daylightBg = new THREE.Color('#eaeff6');
  const obsidianBg = new THREE.Color('#140f0c');
  scene.background = obsidianBg.clone();
  const fog = new THREE.FogExp2('#140f0c', 0.019);
  scene.fog = fog;

  // 1. Pre-baked Dual Studio PMREM IBL (Clinical Daylight + Obsidian Nocturne)
  const daylightPmrem = new ClinicalDaylightPMREM(renderer);
  const obsidianPmrem = new ObsidianLabPMREM(renderer);
  registry.track(daylightPmrem);
  registry.track(obsidianPmrem);
  obsidianPmrem.applyToScene(scene, 1.0);

  // 2. Six Distinct Procedural PBR Texture Stacks (>= 22 unique PBR textures bound to visible meshes!)
  // Rule 2: normalStrength <= 0.62 & normalScale <= 0.26 across all stone/timber/metal materials
  const pbrStacks: PbrTextureStack[] = [];
  const travertinePbr = createItalianTravertinePbr({ size: 256, repeatX: 5, repeatY: 5, normalStrength: 0.52, registry });
  const oakPlinthPbr = createArchitecturalWoodPbr({ size: 256, preset: 'hinoki-cypress', repeatX: 1, repeatY: 1, normalStrength: 0.46, registry });
  const walnutSlatPbr = createArchitecturalWoodPbr({ size: 256, preset: 'walnut-slat', repeatX: 1, repeatY: 1, normalStrength: 0.48, registry });
  const brassGoldPbr = createBrushedMetalPbr({ size: 256, preset: 'champagne-gold', repeatX: 2, repeatY: 1, normalStrength: 0.50, registry });
  const titaniumPbr = createBrushedMetalPbr({ size: 256, preset: 'brushed-titanium', repeatX: 1, repeatY: 2, normalStrength: 0.52, registry });
  const opticalBedPbr = createOpticalBreadboardPbr({ size: 256, repeatX: 3, repeatY: 3, normalStrength: 0.54, registry });
  pbrStacks.push(travertinePbr, oakPlinthPbr, walnutSlatPbr, brassGoldPbr, titaniumPbr, opticalBedPbr);

  const floorMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: travertinePbr.map,
      normalMap: travertinePbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: travertinePbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  const travertineWallMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: travertinePbr.map,
      normalMap: travertinePbr.normalMap,
      normalScale: new THREE.Vector2(0.20, 0.20),
      roughnessMap: travertinePbr.roughnessMap,
      roughness: 0.78,
      metalness: 0.03,
      color: new THREE.Color('#f4f1ea'),
    }),
  );

  const oakDeckMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: oakPlinthPbr.map,
      normalMap: oakPlinthPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: oakPlinthPbr.roughnessMap,
      roughness: 0.54,
      metalness: 0.05,
    }),
  );

  const walnutSlatMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: walnutSlatPbr.map,
      normalMap: walnutSlatPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: walnutSlatPbr.roughnessMap,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );

  const brassMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: brassGoldPbr.map,
      normalMap: brassGoldPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: brassGoldPbr.roughnessMap,
      metalnessMap: brassGoldPbr.metalnessMap,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  const titaniumMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: titaniumPbr.roughnessMap,
      metalnessMap: titaniumPbr.metalnessMap,
      roughness: 0.30,
      metalness: 0.86,
    }),
  );

  const opticalBedMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: opticalBedPbr.map,
      normalMap: opticalBedPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: opticalBedPbr.roughnessMap,
      metalnessMap: opticalBedPbr.metalnessMap,
      roughness: 0.38,
      metalness: 0.72,
    }),
  );

  // 3. Physically Grounded Lighting Rig (Zero PointLights on balanced-swiftshader — Rule 10!)
  const hemiLight = new THREE.HemisphereLight('#f4f8ff', '#cfc6b8', 1.18);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff6e9', 2.25);
  keyLight.position.set(8.5, 13.5, 7.5);
  keyLight.castShadow = true;
  const shadowSize = renderTier === 'high-gpu' ? 1024 : 512;
  renderer.shadowMap.type =
    renderTier === 'high-gpu' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 36;
  keyLight.shadow.camera.left = -9.5;
  keyLight.shadow.camera.right = 9.5;
  keyLight.shadow.camera.top = 9.5;
  keyLight.shadow.camera.bottom = -9.5;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#bfd8f8', 0.85);
  rimLight.position.set(-9.5, 7.5, -6.5);
  scene.add(rimLight);

  // 4. Architectural Library-Archive Rotunda Shell (Rear Framing ONLY — Unobstructed Front Sightline!)
  const galleryGroup = new THREE.Group();
  scene.add(galleryGroup);

  const floorGeo = registry.track(new THREE.CylinderGeometry(20, 20, 0.24, 48));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -3.22;
  floorMesh.receiveShadow = true;
  galleryGroup.add(floorMesh);

  // Flush Brushed-Brass Calibration Floor Rings
  for (const r of [4.85, 7.25]) {
    const inlayGeo = registry.track(new THREE.RingGeometry(r - 0.055, r + 0.055, 64));
    inlayGeo.rotateX(-Math.PI / 2);
    const inlay = new THREE.Mesh(inlayGeo, brassMat);
    inlay.position.y = -3.095;
    galleryGroup.add(inlay);
  }

  // Rule 4: Soft radial contact shadow disc grounding the plinth cleanly onto the travertine floor
  const contactTex = registry.track(createContactShadowTexture(128));
  const contactGeo = registry.track(new THREE.PlaneGeometry(10.8, 10.8));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMesh = new THREE.Mesh(
    contactGeo,
    registry.track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    ),
  );
  contactMesh.position.y = -3.092;
  galleryGroup.add(contactMesh);

  // Rear Curved Archive Colonnade (7 bays sweeping behind Z < -4.2)
  const arcRadius = 11.4;
  const bayAngles = [-1.42, -1.06, -0.71, -0.35, 0.0, 0.35, 0.71, 1.06, 1.42];
  const pilasterGeo = registry.track(new THREE.BoxGeometry(0.68, 9.6, 0.68));
  applyWorldBoxUVs(pilasterGeo, 0.42);
  const pilasterInst = new THREE.InstancedMesh(pilasterGeo, travertineWallMat, bayAngles.length);
  pilasterInst.receiveShadow = true;
  pilasterInst.castShadow = true;

  const capitalGeo = registry.track(new THREE.BoxGeometry(0.84, 0.18, 0.84));
  applyWorldBoxUVs(capitalGeo, 0.5);
  const capitalInst = new THREE.InstancedMesh(capitalGeo, brassMat, bayAngles.length * 2);

  const dummy = new THREE.Object3D();
  bayAngles.forEach((ang, idx) => {
    const px = Math.sin(ang) * arcRadius;
    const pz = -Math.cos(ang) * arcRadius + 0.8;
    dummy.position.set(px, 1.7, pz);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilasterInst.setMatrixAt(idx, dummy.matrix);

    // Base plinth + top capital collar on every pilaster
    dummy.position.set(px, -2.98, pz);
    dummy.updateMatrix();
    capitalInst.setMatrixAt(idx * 2, dummy.matrix);
    dummy.position.set(px, 6.45, pz);
    dummy.updateMatrix();
    capitalInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  pilasterInst.instanceMatrix.needsUpdate = true;
  capitalInst.instanceMatrix.needsUpdate = true;
  galleryGroup.add(pilasterInst, capitalInst);

  // Curved Rear Backing Wall Segments & Upper Clerestory Entablature Beam
  const backWallGeo = registry.track(
    new THREE.CylinderGeometry(arcRadius + 0.45, arcRadius + 0.45, 9.8, 36, 1, true, Math.PI * 0.56, Math.PI * 0.88),
  );
  const backWallMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: travertinePbr.map,
      normalMap: travertinePbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: travertinePbr.roughnessMap,
      roughness: 0.82,
      metalness: 0.02,
      color: new THREE.Color('#eef1f6'),
      side: THREE.BackSide,
    }),
  );
  const backWall = new THREE.Mesh(backWallGeo, backWallMat);
  backWall.position.set(0, 1.8, 0.8);
  galleryGroup.add(backWall);

  const entablatureGeo = registry.track(
    new THREE.TorusGeometry(arcRadius, 0.34, 12, 48, Math.PI * 0.92),
  );
  entablatureGeo.rotateX(Math.PI / 2);
  entablatureGeo.rotateZ(Math.PI * 1.04);
  const entablature = new THREE.Mesh(entablatureGeo, travertineWallMat);
  entablature.position.set(0, 6.6, 0.8);
  galleryGroup.add(entablature);

  // Instanced Acoustic Walnut Timber Slats recessed in the rear library niches (1 draw call!)
  const slatCount = 56;
  const slatGeo = registry.track(new THREE.BoxGeometry(0.11, 7.6, 0.18));
  applyWorldBoxUVs(slatGeo, 0.5);
  const slatInst = new THREE.InstancedMesh(slatGeo, walnutSlatMat, slatCount);
  for (let i = 0; i < slatCount; i++) {
    const t = i / (slatCount - 1);
    const ang = -1.36 + t * 2.72;
    const sx = Math.sin(ang) * (arcRadius + 0.12);
    const sz = -Math.cos(ang) * (arcRadius + 0.12) + 0.8;
    dummy.position.set(sx, 1.35, sz);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    slatInst.setMatrixAt(i, dummy.matrix);
  }
  slatInst.instanceMatrix.needsUpdate = true;
  galleryGroup.add(slatInst);

  // Instanced Archival Folio Volumes lining the 4 central rear shelves (authentic Library-Archive cue!)
  const bookCount = 96;
  const bookGeo = registry.track(new THREE.BoxGeometry(0.16, 0.72, 0.36));
  const bookMat = registry.track(
    new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.06 }),
  );
  const bookInst = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
  const bookPalette = ['#1e3a5f', '#334155', '#9a5b32', '#285e50', '#c7b8a1', '#4c3a6e'];
  const bookCol = new THREE.Color();
  for (let i = 0; i < bookCount; i++) {
    const shelfRow = Math.floor(i / 24);
    const colIdx = i % 24;
    const ang = -0.96 + (colIdx / 23) * 1.92;
    const rBook = arcRadius - 0.18;
    const bx = Math.sin(ang) * rBook;
    const bz = -Math.cos(ang) * rBook + 0.8;
    const by = -2.1 + shelfRow * 1.25;
    const hScale = 0.82 + ((i * 19) % 10) * 0.032;
    dummy.position.set(bx, by + (hScale - 1) * 0.36, bz);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.set(1, hScale, 1);
    dummy.updateMatrix();
    bookInst.setMatrixAt(i, dummy.matrix);
    bookCol.set(bookPalette[(i * 7 + shelfRow) % bookPalette.length]);
    bookInst.setColorAt(i, bookCol);
  }
  bookInst.instanceMatrix.needsUpdate = true;
  if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
  galleryGroup.add(bookInst);

  // Rule 4: 4 Curved Oak-and-Brass Library Mezzanine Shelf Ledges physically supporting every folio row
  const shelfSegmentsPerRow = 18;
  const shelfPlankGeo = registry.track(new THREE.BoxGeometry(1.38, 0.085, 0.56));
  applyWorldBoxUVs(shelfPlankGeo, 0.5);
  const shelfPlankInst = new THREE.InstancedMesh(
    shelfPlankGeo,
    oakDeckMat,
    4 * shelfSegmentsPerRow,
  );
  const shelfLipGeo = registry.track(new THREE.BoxGeometry(1.38, 0.028, 0.04));
  const shelfLipInst = new THREE.InstancedMesh(
    shelfLipGeo,
    brassMat,
    4 * shelfSegmentsPerRow,
  );
  let shelfIdx = 0;
  for (let shelfRow = 0; shelfRow < 4; shelfRow++) {
    const shelfY = -2.1 + shelfRow * 1.25 - 0.39;
    for (let seg = 0; seg < shelfSegmentsPerRow; seg++) {
      const ang = -1.04 + ((seg + 0.5) / shelfSegmentsPerRow) * 2.08;
      const rShelf = arcRadius - 0.16;
      dummy.position.set(Math.sin(ang) * rShelf, shelfY, -Math.cos(ang) * rShelf + 0.8);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      shelfPlankInst.setMatrixAt(shelfIdx, dummy.matrix);

      const rLip = rShelf - 0.29;
      dummy.position.set(Math.sin(ang) * rLip, shelfY + 0.015, -Math.cos(ang) * rLip + 0.8);
      dummy.updateMatrix();
      shelfLipInst.setMatrixAt(shelfIdx, dummy.matrix);
      shelfIdx += 1;
    }
  }
  shelfPlankInst.instanceMatrix.needsUpdate = true;
  shelfLipInst.instanceMatrix.needsUpdate = true;
  galleryGroup.add(shelfPlankInst, shelfLipInst);

  // 5. Sculpted Sunlit Oak & Travertine Archival Plinth + SectionCutawayGLSL Vault (Shader #4!)
  const plinthGroup = new THREE.Group();
  scene.add(plinthGroup);

  // Lathed Brushed-Slate & Brass Stepped Architectural Console Pedestal (continuous LatheGeometry — Rule 1!)
  const consoleProfile = [
    new THREE.Vector2(4.78, -0.26),
    new THREE.Vector2(4.72, -0.14),
    new THREE.Vector2(4.56, -0.10),
    new THREE.Vector2(4.50, 0.02),
    new THREE.Vector2(4.36, 0.06),
    new THREE.Vector2(4.32, 0.16),
    new THREE.Vector2(4.18, 0.22),
    new THREE.Vector2(3.85, 0.22),
    new THREE.Vector2(3.75, 0.12),
    new THREE.Vector2(0.01, 0.12),
  ];
  const lowerPlinthGeo = registry.track(new THREE.LatheGeometry(consoleProfile, 48));
  const lowerPlinth = new THREE.Mesh(lowerPlinthGeo, travertineWallMat);
  lowerPlinth.position.y = -2.86;
  lowerPlinth.receiveShadow = true;
  lowerPlinth.castShadow = true;
  plinthGroup.add(lowerPlinth);

  // SectionCutawayGLSL Archival Grounding Vault Shroud (slices deeply open in Cutaway mode with molten-gold rim!)
  const sectionController = new SectionPlaneController(8.0);
  const cutawayDrumMat = registry.track(
    createSectionCutawayMaterial({
      baseColorHex: '#2c211b',
      pocheColorHex: '#18110d',
      rimColorHex: '#e6a944',
      rimWidth: 0.22,
    }),
  );
  sectionController.registerCutawayMaterial(cutawayDrumMat);

  const cutawayDrumGeo = registry.track(new THREE.CylinderGeometry(4.02, 4.18, 0.86, 48));
  const cutawayDrum = new THREE.Mesh(cutawayDrumGeo, cutawayDrumMat);
  cutawayDrum.position.y = -2.42;
  cutawayDrum.receiveShadow = true;
  cutawayDrum.castShadow = true;
  plinthGroup.add(cutawayDrum);

  // Archival Cartography Table Top (hides cleanly in Cutaway mode to open the full grounding vault!)
  const oakDeckGeo = registry.track(new THREE.CylinderGeometry(3.88, 3.96, 0.14, 48));
  applyWorldBoxUVs(oakDeckGeo, 0.42);
  const oakDeckMesh = new THREE.Mesh(oakDeckGeo, oakDeckMat);
  oakDeckMesh.position.y = -2.07;
  oakDeckMesh.receiveShadow = true;
  oakDeckMesh.castShadow = true;
  plinthGroup.add(oakDeckMesh);

  // Recessed Optical Metrology Calibration Bed (binds OpticalBreadboard PBR stack)
  const opticalBedGeo = registry.track(new THREE.CylinderGeometry(3.32, 3.36, 0.06, 48));
  const opticalBedMesh = new THREE.Mesh(opticalBedGeo, opticalBedMat);
  opticalBedMesh.position.y = -1.98;
  opticalBedMesh.receiveShadow = true;
  plinthGroup.add(opticalBedMesh);

  // Chamfered Brushed-Titanium & Gold Plinth Bezels
  const outerBezelGeo = registry.track(new THREE.TorusGeometry(3.92, 0.072, 16, 72));
  outerBezelGeo.rotateX(Math.PI / 2);
  const outerBezel = new THREE.Mesh(outerBezelGeo, titaniumMat);
  outerBezel.position.y = -2.01;
  plinthGroup.add(outerBezel);

  const innerBrassBezelGeo = registry.track(new THREE.TorusGeometry(3.35, 0.042, 14, 72));
  innerBrassBezelGeo.rotateX(Math.PI / 2);
  const innerBrassBezel = new THREE.Mesh(innerBrassBezelGeo, brassMat);
  innerBrassBezel.position.y = -1.96;
  plinthGroup.add(innerBrassBezel);

  // Recessed Internal Grounding & Provenance Matrix Core (strictly inside cutaway drum radius <= 3.1!)
  const internalVaultGroup = new THREE.Group();
  plinthGroup.add(internalVaultGroup);

  const bladeCount = 32;
  const bladeGeo = registry.track(new THREE.BoxGeometry(0.16, 0.72, 0.76));
  const bladeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#e2a84b',
      emissive: '#d97724',
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.76,
    }),
  );
  const bladeInst = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
  const bladeCapGeo = registry.track(new THREE.BoxGeometry(0.10, 0.14, 0.80));
  const bladeCapMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.45,
    }),
  );
  const bladeCapInst = new THREE.InstancedMesh(bladeCapGeo, bladeCapMat, bladeCount);
  const bladeColor = new THREE.Color();
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    const r = i % 2 === 0 ? 2.52 : 1.66;
    const hScale = 0.82 + (i % 4) * 0.12;
    dummy.position.set(Math.cos(a) * r, -2.32, Math.sin(a) * r);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(1, hScale, 1);
    dummy.updateMatrix();
    bladeInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.cos(a) * r, -2.32 + 0.36 * hScale + 0.06, Math.sin(a) * r);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bladeCapInst.setMatrixAt(i, dummy.matrix);

    bladeColor.set(i % 3 === 0 ? '#e07238' : i % 3 === 1 ? '#e6b44c' : '#34d399');
    bladeInst.setColorAt(i, bladeColor);
    bladeCapInst.setColorAt(i, bladeColor);
  }
  bladeInst.instanceMatrix.needsUpdate = true;
  bladeCapInst.instanceMatrix.needsUpdate = true;
  if (bladeInst.instanceColor) bladeInst.instanceColor.needsUpdate = true;
  if (bladeCapInst.instanceColor) bladeCapInst.instanceColor.needsUpdate = true;
  internalVaultGroup.add(bladeInst, bladeCapInst);

  // Monumental Lathed Brass Faithfulness Entailment Spindle + Twin Luminous Gyro Rings inside Cutaway Vault
  const spindleProfile = [
    new THREE.Vector2(0.01, -0.44),
    new THREE.Vector2(0.84, -0.44),
    new THREE.Vector2(0.78, -0.28),
    new THREE.Vector2(0.62, -0.20),
    new THREE.Vector2(0.68, -0.06),
    new THREE.Vector2(0.52, 0.06),
    new THREE.Vector2(0.60, 0.20),
    new THREE.Vector2(0.42, 0.34),
    new THREE.Vector2(0.46, 0.46),
    new THREE.Vector2(0.24, 0.56),
    new THREE.Vector2(0.01, 0.62),
  ];
  const coreSpindleGeo = registry.track(new THREE.LatheGeometry(spindleProfile, 40));
  const coreSpindle = new THREE.Mesh(coreSpindleGeo, brassMat);
  coreSpindle.position.y = -2.26;
  internalVaultGroup.add(coreSpindle);

  const spindleGlowMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.62,
    }),
  );
  const vaultGyroA = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.96, 0.045, 16, 56)),
    spindleGlowMat,
  );
  vaultGyroA.position.y = -2.14;
  vaultGyroA.rotation.x = Math.PI * 0.42;

  const vaultGyroB = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(1.18, 0.032, 14, 56)),
    brassMat,
  );
  vaultGyroB.position.y = -2.14;
  vaultGyroB.rotation.x = -Math.PI * 0.38;
  internalVaultGroup.add(vaultGyroA, vaultGyroB);

  // 4 Machined Brushed-Titanium Cantilevered Calibration Pylons bolted onto Plinth Flanges (Rule 4!)
  const pylonAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  const pylonGeo = registry.track(new THREE.CylinderGeometry(0.055, 0.082, 4.35, 12));
  const pylonInst = new THREE.InstancedMesh(pylonGeo, titaniumMat, 4);
  pylonInst.castShadow = true;

  const collarGeo = registry.track(new THREE.CylinderGeometry(0.135, 0.155, 0.12, 16));
  const collarInst = new THREE.InstancedMesh(collarGeo, brassMat, 20); // 4 base flanges + 4*4 tier clamps

  let collarIdx = 0;
  pylonAngles.forEach((ang, pIdx) => {
    const px = Math.cos(ang) * 3.74;
    const pz = Math.sin(ang) * 3.74;
    dummy.position.set(px, 0.14, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pylonInst.setMatrixAt(pIdx, dummy.matrix);

    // Base bolt flange seated directly onto oak/titanium plinth deck
    dummy.position.set(px, -1.96, pz);
    dummy.scale.set(1.35, 1.2, 1.35);
    dummy.updateMatrix();
    collarInst.setMatrixAt(collarIdx++, dummy.matrix);

    // 4 strata mounting clamps aligned exactly to HNSW tier elevations
    for (let t = 0; t < 4; t++) {
      dummy.position.set(px, HNSW_TIER_Y[t], pz);
      dummy.scale.set(0.92, 0.72, 0.92);
      dummy.updateMatrix();
      collarInst.setMatrixAt(collarIdx++, dummy.matrix);
    }
  });
  pylonInst.instanceMatrix.needsUpdate = true;
  collarInst.instanceMatrix.needsUpdate = true;
  plinthGroup.add(pylonInst, collarInst);

  // 6. 4 Translucent Engraved-Glass HNSW Strata Planes (L0..L3 — HnswStrataGlassGLSL Shader #1!)
  const strataGroup = new THREE.Group();
  scene.add(strataGroup);
  const strataGlassMaterials: THREE.ShaderMaterial[] = [];

  for (let layer = 0; layer < 4; layer++) {
    const radius = HNSW_TIER_R[layer];
    const y = HNSW_TIER_Y[layer];

    const discGeo = registry.track(new THREE.CircleGeometry(radius, 48));
    discGeo.rotateX(-Math.PI / 2);
    const glassMat = registry.track(
      createHnswStrataGlassMaterial({
        layerIndex: layer,
        radius,
        glassTintHex: layer === 3 ? '#dce7f7' : '#e6eef8',
        gridColorHex: layer === 3 ? '#1e3a8a' : '#335280',
        pulseColorHex: layer === 0 ? '#0d9488' : layer === 2 ? '#b45309' : '#2563eb',
        opacity: 0.16 + layer * 0.025,
      }),
    );
    strataGlassMaterials.push(glassMat);

    const disc = new THREE.Mesh(discGeo, glassMat);
    disc.position.y = y;
    disc.renderOrder = 2 + layer;
    strataGroup.add(disc);

    // Sculpted Chamfered Brass Perimeter Bezel Rim on each engraved glass plane
    const rimGeo = registry.track(new THREE.TorusGeometry(radius, 0.032, 18, 84));
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, layer % 2 === 0 ? brassMat : titaniumMat);
    rim.position.y = y;
    strataGroup.add(rim);

    // 4 Machined Cantilever Support Struts connecting each glass rim to the 4 outer pylons
    const armLen = Math.max(0.12, 3.74 - radius);
    for (const ang of pylonAngles) {
      const armGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.018, armLen, 10));
      armGeo.rotateZ(Math.PI / 2);
      const arm = new THREE.Mesh(armGeo, titaniumMat);
      const midR = radius + armLen * 0.5;
      arm.position.set(Math.cos(ang) * midR, y, Math.sin(ang) * midR);
      arm.rotation.y = -ang;
      strataGroup.add(arm);
    }
  }

  // 128 Precision Brushed-Brass Vernier Graduation Pins riveted around all 4 HNSW glass rims (1 draw call!)
  const vernierPerTier = 32;
  const vernierGeo = registry.track(new THREE.BoxGeometry(0.028, 0.045, 0.14));
  const vernierInst = new THREE.InstancedMesh(vernierGeo, brassMat, 4 * vernierPerTier);
  let vIdx = 0;
  for (let layer = 0; layer < 4; layer++) {
    const r = HNSW_TIER_R[layer] - 0.04;
    const y = HNSW_TIER_Y[layer] + 0.026;
    for (let k = 0; k < vernierPerTier; k++) {
      const a = (k / vernierPerTier) * Math.PI * 2;
      const major = k % 4 === 0;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.set(major ? 1.5 : 0.85, major ? 1.35 : 0.85, major ? 1.4 : 0.85);
      dummy.updateMatrix();
      vernierInst.setMatrixAt(vIdx++, dummy.matrix);
    }
  }
  vernierInst.instanceMatrix.needsUpdate = true;
  strataGroup.add(vernierInst);

  // 7. Radiant L3 Query Beacon Astrolabe (Continuous Lofted LatheGeometry — Rule 1!)
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, HNSW_TIER_Y[3] + 0.42, 0);
  scene.add(beaconGroup);

  const beaconCoreMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      emissive: '#3b82f6',
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.55,
    }),
  );
  const beaconCore = new THREE.Mesh(
    registry.track(createQueryBeaconFinialGeometry()),
    beaconCoreMat,
  );
  beaconCore.scale.setScalar(0.72);
  beaconCore.castShadow = true;
  beaconGroup.add(beaconCore);

  const beaconRingA = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.56, 0.024, 12, 48)),
    brassMat,
  );
  const beaconRingB = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.74, 0.018, 12, 48)),
    titaniumMat,
  );
  beaconRingB.rotation.x = Math.PI * 0.42;
  beaconGroup.add(beaconRingA, beaconRingB);

  // 8. Cross-Encoder Reranking Elevation Spotlight Cone (VolumetricFieldGLSL — Shader #3!)
  const spotlightMat = registry.track(
    createVolumetricFieldMaterial({
      primaryColorHex: '#1d4ed8',
      accentColorHex: '#d99b26',
      opacity: 0.36,
    }),
  );
  const spotlightGeo = registry.track(new THREE.CylinderGeometry(0.32, 2.55, 3.65, 32, 1, true));
  const spotlightCone = new THREE.Mesh(spotlightGeo, spotlightMat);
  spotlightCone.position.set(0, 0.45, 0);
  spotlightCone.renderOrder = 8;
  scene.add(spotlightCone);

  // 9. Faithfulness Guard Perimeter Shield Ring & Quarantine Dome (AirlockGateShockwaveGLSL — Shader #5!)
  const airlockMat = registry.track(
    createAirlockGateShockwaveMaterial({ blocked: false, active: 0.45 }),
  );
  const guardRibbonGeo = registry.track(new THREE.CylinderGeometry(3.72, 3.72, 0.34, 48, 1, true));
  const guardRibbon = new THREE.Mesh(guardRibbonGeo, airlockMat);
  guardRibbon.position.y = -1.72;
  guardRibbon.renderOrder = 7;
  scene.add(guardRibbon);

  // Dedicated Quarantine Containment Dome around Adversarial Poison Cluster (visible when poison injected)
  const poisonGroup = new THREE.Group();
  poisonGroup.position.set(2.15, 0.36, 1.35);
  poisonGroup.visible = false;
  scene.add(poisonGroup);

  const poisonCoreGeo = registry.track(new THREE.OctahedronGeometry(0.34, 0));
  const poisonCoreMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#be123c',
      emissive: '#f43f5e',
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.38,
    }),
  );
  const poisonCoreMesh = new THREE.Mesh(poisonCoreGeo, poisonCoreMat);
  poisonGroup.add(poisonCoreMesh);

  // Secondary adversarial thorns bolted into the poison cluster core
  const thornGeo = registry.track(new THREE.ConeGeometry(0.11, 0.48, 5));
  const thornDirs: Array<[number, number, number]> = [
    [1, 0.4, 0],
    [-1, 0.35, 0.2],
    [0.15, 0.5, 1],
    [-0.2, -0.4, -1],
    [0, 1, 0],
    [0, -1, 0],
  ];
  for (const [dx, dy, dz] of thornDirs) {
    const thorn = new THREE.Mesh(thornGeo, poisonCoreMat);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    thorn.position.copy(dir).multiplyScalar(0.34);
    thorn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    poisonGroup.add(thorn);
  }

  const poisonDomeMat = registry.track(
    createAirlockGateShockwaveMaterial({ blocked: false, active: 0.85 }),
  );
  const poisonDomeMesh = new THREE.Mesh(
    registry.track(new THREE.IcosahedronGeometry(0.84, 2)),
    poisonDomeMat,
  );
  poisonDomeMesh.renderOrder = 10;
  poisonGroup.add(poisonDomeMesh);

  const poisonLockRing = new THREE.Mesh(
    registry.track(new THREE.TorusGeometry(0.92, 0.025, 10, 40)),
    brassMat,
  );
  poisonLockRing.rotation.x = Math.PI * 0.44;
  poisonGroup.add(poisonLockRing);

  const poisonHitMesh = new THREE.Mesh(
    registry.track(new THREE.SphereGeometry(0.95, 12, 12)),
    registry.track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
  );
  poisonHitMesh.userData = { isPoisonHit: true };
  poisonGroup.add(poisonHitMesh);

  // 10. Faceted Crystalline Document-Chunk Nodes (1 single InstancedMesh for ALL corpus chunks!)
  const MAX_CHUNK_INSTANCES = 96;
  const crystalGeo = registry.track(createFacetedCrystalGeometry(0.19, 0.42));
  const crystalMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.20,
      metalness: 0.34,
    }),
  );
  const chunkInstancedMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, MAX_CHUNK_INSTANCES);
  chunkInstancedMesh.count = 0;
  chunkInstancedMesh.castShadow = true;
  chunkInstancedMesh.receiveShadow = true;
  chunkInstancedMesh.userData.tvtHeroTarget = true;
  scene.add(chunkInstancedMesh);

  // Rule 13: Tag hero constellation, plinth & strata assembly so 5-ray LOS distinguishes hero vs walls
  for (const heroGroup of [plinthGroup, strataGroup, beaconGroup]) {
    heroGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.userData.tvtHeroTarget = true;
      }
    });
  }

  // Dynamic Group for HNSW LineSegments, RRF Fusion Tubes, Provenance Filaments & Top-K Elevation Rings
  const dynamicGroup = new THREE.Group();
  scene.add(dynamicGroup);

  // Wave 18 Living World: Knowledge Architect, Illuminated Query Console, Retriever Probe & Citation Seal
  const livingActors = buildLivingArchiveActors(registry, {
    travertineWallMat,
    oakDeckMat,
    walnutSlatMat,
    brassMat,
    titaniumMat,
  });
  livingActors.rootGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData.tvtHeroTarget = true;
    }
  });
  scene.add(livingActors.rootGroup);

  const defaultChoreography = evaluateArchiveChoreography(createArchiveDirectorState());
  const rrfBeamMaterials: THREE.ShaderMaterial[] = [];
  const elevationRings: THREE.Mesh[] = [];
  let mappedNodes: MappedNodeInstance[] = [];
  let currentLightingMode: ObservatoryLightingMode = 'obsidian';
  let lastAppliedDimFactor = 0;
  const beaconTargetPos = new THREE.Vector3(0, HNSW_TIER_Y[3] + 0.42, 0);
  const scratchColor = new THREE.Color();
  const dimDummy = new THREE.Object3D();

  const clearDynamicGroup = () => {
    rrfBeamMaterials.length = 0;
    elevationRings.length = 0;
    while (dynamicGroup.children.length > 0) {
      const child = dynamicGroup.children[0];
      dynamicGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else if (m && m !== brassMat && m !== titaniumMat) m.dispose();
        }
      });
    }
  };

  const syncState: ArchiveObservatoryController['syncState'] = ({
    snapshot,
    lightingMode,
    cutawayEnabled,
    showHnswLayers,
    enableReranker,
    selectedNodeId,
  }) => {
    currentLightingMode = lightingMode;
    const isObsidian = lightingMode === 'obsidian';

    // Dirty-checked PMREM environment swap (Rule 10 + DARK #4 Espresso-Obsidian, Terracotta & Ivory-Gold!)
    if (isObsidian) {
      obsidianPmrem.applyToScene(scene, 1.0);
      scene.background = obsidianBg;
      fog.color.copy(obsidianBg);
      fog.density = 0.019;
      hemiLight.color.set('#8a5a3c');
      hemiLight.groundColor.set('#160e0a');
      hemiLight.intensity = 0.85;
      keyLight.color.set('#ffe4b8');
      keyLight.intensity = 2.15;
      rimLight.color.set('#f0a460');
      rimLight.intensity = 1.12;
      floorMat.color.set('#28201b');
      backWallMat.color.set('#261a14');
      travertineWallMat.color.set('#3d2a20');
      oakDeckMat.color.set('#a8623b');
      walnutSlatMat.color.set('#7a4326');
      beaconCoreMat.color.set('#d99a2b');
      beaconCoreMat.emissive.set('#f5b942');
      beaconCoreMat.emissiveIntensity = 1.05;
      cutawayDrumMat.uniforms.uBaseColor.value.set('#2c211b');
      cutawayDrumMat.uniforms.uAmbientColor.value.set('#8f5432');
      renderer.toneMappingExposure = 1.12;
    } else {
      daylightPmrem.applyToScene(scene, 0.96);
      scene.background = daylightBg;
      fog.color.copy(daylightBg);
      fog.density = 0.015;
      hemiLight.color.set('#f4f8ff');
      hemiLight.groundColor.set('#cfc6b8');
      hemiLight.intensity = 1.18;
      keyLight.color.set('#fff6e9');
      keyLight.intensity = 2.25;
      rimLight.color.set('#bfd8f8');
      rimLight.intensity = 0.85;
      floorMat.color.set('#ffffff');
      backWallMat.color.set('#eef1f6');
      travertineWallMat.color.set('#f4f1ea');
      oakDeckMat.color.set('#ffffff');
      walnutSlatMat.color.set('#ffffff');
      beaconCoreMat.color.set('#1d4ed8');
      beaconCoreMat.emissive.set('#3b82f6');
      beaconCoreMat.emissiveIntensity = 0.85;
      cutawayDrumMat.uniforms.uBaseColor.value.set('#dfd7c8');
      cutawayDrumMat.uniforms.uAmbientColor.value.set('#b6c8e0');
      renderer.toneMappingExposure = 1.04;
    }

    // Hallucination-Guard Cutaway deeply slices plinth drum & elevates HNSW canopy to expose glowing vault!
    sectionController.setCutaway(cutawayEnabled ? -2.68 : null);
    sectionController.update(1.0, 9.0);
    oakDeckMesh.visible = !cutawayEnabled;
    opticalBedMesh.visible = !cutawayEnabled;
    internalVaultGroup.visible = cutawayEnabled;
    bladeMat.emissiveIntensity = cutawayEnabled ? 1.35 : 0.65;
    bladeCapMat.emissiveIntensity = cutawayEnabled ? 1.65 : 0.95;
    spindleGlowMat.emissiveIntensity = cutawayEnabled ? 1.55 : 0.95;
    strataGroup.visible = showHnswLayers;
    strataGroup.position.y = cutawayEnabled ? 0.72 : 0.0;

    // Update HNSW strata shader polarity & query sonar origin
    const qX = Math.max(-1.1, Math.min(1.1, snapshot.queryAnchor.x * 0.25));
    const qZ = Math.max(-1.1, Math.min(1.1, snapshot.queryAnchor.z * 0.25));
    beaconTargetPos.set(qX, HNSW_TIER_Y[3] + 0.42, qZ);

    for (let i = 0; i < strataGlassMaterials.length; i++) {
      const mat = strataGlassMaterials[i];
      mat.uniforms.uDarkMode.value = isObsidian ? 1.0 : 0.0;
      mat.uniforms.uOpacity.value = cutawayEnabled ? 0.06 : 0.16 + i * 0.025;
      (mat.uniforms.uQueryOriginXZ.value as THREE.Vector2).set(qX, qZ);
      if (isObsidian) {
        (mat.uniforms.uGlassTint.value as THREE.Color).set('#261b15');
        (mat.uniforms.uGridColor.value as THREE.Color).set('#e2a84b');
        (mat.uniforms.uPulseColor.value as THREE.Color).set('#e06d38');
      } else {
        (mat.uniforms.uGlassTint.value as THREE.Color).set(i === 3 ? '#dbe6f7' : '#e6edf7');
        (mat.uniforms.uGridColor.value as THREE.Color).set(i === 3 ? '#1e3a8a' : '#3b598a');
        (mat.uniforms.uPulseColor.value as THREE.Color).set(i === 0 ? '#0d9488' : i === 2 ? '#b45309' : '#1d4ed8');
      }
    }

    // Cross-Encoder Spotlight cone positioning & active state
    spotlightCone.visible = enableReranker && !cutawayEnabled;
    spotlightCone.position.set(qX * 0.55, 0.42, qZ * 0.55);
    spotlightMat.uniforms.uActive.value = enableReranker ? 1.0 : 0.0;
    (spotlightMat.uniforms.uPrimaryColor.value as THREE.Color).set(
      isObsidian ? '#e5a93c' : '#1d4ed8',
    );
    (spotlightMat.uniforms.uAccentColor.value as THREE.Color).set(
      isObsidian ? '#dc602e' : '#c27803',
    );

    // Map corpus nodes into InstancedMesh (non-poison nodes inside InstancedMesh, poison in dedicated thorn cluster)
    const nonPoison = snapshot.nodes.filter((n) => !n.isPoison).slice(0, MAX_CHUNK_INSTANCES);
    const poisonNode = snapshot.nodes.find((n) => n.isPoison) ?? null;

    mappedNodes = [];
    const posById = new Map<string, THREE.Vector3>();

    nonPoison.forEach((node, idx) => {
      const { pos, tier } = mapNodeToObservatoryPosition(node, enableReranker);
      const isSelected = node.id === selectedNodeId;
      const isTop1 = node.rank === 1;
      const isTopK = node.rank !== null;
      const scale = isSelected ? 1.55 : isTop1 ? 1.48 : isTopK ? 1.18 : tier >= 1 ? 0.96 : 0.74;

      dummy.position.copy(pos);
      dummy.rotation.set(0, idx * 0.65, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      chunkInstancedMesh.setMatrixAt(idx, dummy.matrix);

      const paletteEntry = CLUSTER_CRYSTAL_HEX[node.cluster];
      scratchColor.set(isObsidian ? paletteEntry.obsidian : paletteEntry.daylight);
      if (isTop1 || isSelected) {
        scratchColor.lerp(new THREE.Color(isObsidian ? '#fde68a' : '#f59e0b'), 0.28);
      }
      chunkInstancedMesh.setColorAt(idx, scratchColor);

      mappedNodes.push({ node, worldPos: pos, tier, scale });
      posById.set(node.id, pos);
    });
    chunkInstancedMesh.count = nonPoison.length;
    chunkInstancedMesh.instanceMatrix.needsUpdate = true;
    if (chunkInstancedMesh.instanceColor) chunkInstancedMesh.instanceColor.needsUpdate = true;

    // Adversarial Poison Thorn Cluster + AirlockGateShockwaveGLSL Containment Dome
    if (poisonNode) {
      poisonGroup.visible = true;
      posById.set(poisonNode.id, poisonGroup.position.clone());
      const breached = !poisonNode.quarantined;
      poisonDomeMat.uniforms.uBlocked.value = breached ? 1.0 : 0.0;
      poisonDomeMat.uniforms.uActive.value = breached ? 0.65 : 0.92;
      airlockMat.uniforms.uBlocked.value = breached ? 1.0 : 0.0;
      airlockMat.uniforms.uActive.value = breached ? 0.88 : 0.72;
    } else {
      poisonGroup.visible = false;
      airlockMat.uniforms.uBlocked.value = 0.0;
      airlockMat.uniforms.uActive.value = 0.42;
    }

    // Rebuild dynamic HNSW LineSegments, RRF Fusion Conduits & Citation Provenance Filaments
    clearDynamicGroup();

    // A. Single Batched LineSegments for ALL HNSW edges + vertical inter-layer rails
    if (showHnswLayers) {
      const linePositions: number[] = [];
      const lineColors: number[] = [];
      const cL0 = new THREE.Color(isObsidian ? '#d99b43' : '#476591');
      const cL1 = new THREE.Color(isObsidian ? '#e06d38' : '#b45309');
      const cHop = new THREE.Color(isObsidian ? '#fbbf24' : '#047857');

      for (const edge of snapshot.edges) {
        const a = posById.get(edge.sourceId);
        const b = posById.get(edge.targetId);
        if (!a || !b) continue;
        linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        const col = edge.layer === 1 ? cL1 : cL0;
        lineColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
      }

      // Active HNSW hop descent segments
      for (const step of snapshot.hnswTrace.steps) {
        const a = posById.get(step.fromId);
        const b = posById.get(step.toId);
        if (!a || !b) continue;
        linePositions.push(a.x, a.y + 0.06, a.z, b.x, b.y + 0.06, b.z);
        lineColors.push(cHop.r, cHop.g, cHop.b, cHop.r, cHop.g, cHop.b);
      }

      if (linePositions.length > 0) {
        const edgeGeo = new THREE.BufferGeometry();
        edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
        edgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3));
        const edgeMat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: isObsidian ? 0.52 : 0.42,
        });
        dynamicGroup.add(new THREE.LineSegments(edgeGeo, edgeMat));
      }
    }

    // B. Live BM25 + Dense Cosine RRF Fusion Conduits (RrfBeamFlowGLSL — Shader #2!)
    // + Citation-Grounding Provenance Filaments down to the sunlit oak archival plinth
    const provenanceCoords: number[] = [];
    snapshot.beams.forEach((beam, idx) => {
      const targetPos = posById.get(beam.targetNodeId);
      if (!targetPos) return;

      const mid = beaconTargetPos.clone().lerp(targetPos, 0.5);
      mid.y += 0.48 + (5 - beam.rank) * 0.1;
      mid.x += (idx % 2 === 0 ? 1 : -1) * 0.24;

      const curve = new THREE.QuadraticBezierCurve3(beaconTargetPos.clone(), mid, targetPos.clone());
      const radius = beam.rank === 1 ? 0.052 : Math.max(0.024, 0.040 * beam.intensity);
      const tubeGeo = new THREE.TubeGeometry(curve, 26, radius, 8, false);
      const beamMat = createRrfBeamFlowMaterial({
        alpha: snapshot.alpha,
        intensity: beam.intensity,
        isBreach: beam.isBreach,
      });
      beamMat.uniforms.uDarkMode.value = isObsidian ? 1.0 : 0.0;
      rrfBeamMaterials.push(beamMat);

      const tube = new THREE.Mesh(tubeGeo, beamMat);
      tube.renderOrder = 9;
      dynamicGroup.add(tube);

      // Sculpted Brass/Emerald Elevation Halo Ring around each Top-K Reranked Citation Crystal
      const ringRadius = beam.rank === 1 ? 0.48 : 0.34;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadius, beam.rank === 1 ? 0.026 : 0.018, 10, 32),
        beam.rank === 1 ? brassMat : titaniumMat,
      );
      ring.position.copy(targetPos);
      ring.rotation.x = Math.PI * 0.5;
      dynamicGroup.add(ring);
      elevationRings.push(ring);

      // Vertical Citation-Grounding Provenance Filament anchoring winning chunk to the archival plinth
      provenanceCoords.push(targetPos.x, targetPos.y - 0.22, targetPos.z, targetPos.x, -1.96, targetPos.z);

      // Grounding Contact Disc on the archival plinth bed for each winning citation
      const padGeo = new THREE.RingGeometry(0.11, 0.18, 20);
      padGeo.rotateX(-Math.PI / 2);
      const pad = new THREE.Mesh(padGeo, brassMat);
      pad.position.set(targetPos.x, -1.945, targetPos.z);
      dynamicGroup.add(pad);
    });

    if (provenanceCoords.length > 0) {
      const provGeo = new THREE.BufferGeometry();
      provGeo.setAttribute('position', new THREE.Float32BufferAttribute(provenanceCoords, 3));
      const provMat = new THREE.LineBasicMaterial({
        color: isObsidian ? 0x34d399 : 0x047857,
        transparent: true,
        opacity: 0.76,
      });
      dynamicGroup.add(new THREE.LineSegments(provGeo, provMat));
    }

    // Selected node precision focus halo
    if (selectedNodeId) {
      const selPos = posById.get(selectedNodeId);
      if (selPos) {
        const selRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.03, 12, 42),
          brassMat,
        );
        selRing.position.copy(selPos);
        selRing.rotation.x = Math.PI * 0.45;
        dynamicGroup.add(selRing);
        elevationRings.push(selRing);
      }
    }

    // Sync Wave 18 Living World actor waypoints & Top-K candidate crystal world positions
    const rankedMapped = [...mappedNodes]
      .filter((m) => m.node.rank !== null && !m.node.quarantined)
      .sort((a, b) => (a.node.rank ?? 99) - (b.node.rank ?? 99));
    const fallbackSorted = [...mappedNodes].sort((a, b) => b.node.finalScore - a.node.finalScore);
    const topOrdered = rankedMapped.length >= 3 ? rankedMapped : fallbackSorted;
    const topCandidateWorlds = topOrdered.slice(0, 4).map((m) => m.worldPos);

    const l2Node = mappedNodes.find((m) => m.tier === 2) ?? topOrdered[0];
    const l1Node =
      mappedNodes.find((m) => m.tier === 1 && m.node.rank !== null) ??
      mappedNodes.find((m) => m.tier === 1) ??
      topOrdered[1];
    const l0Node =
      mappedNodes.find((m) => m.tier === 0 && m.node.rank !== null) ??
      mappedNodes.find((m) => m.tier === 0) ??
      topOrdered[2];

    const hopWaypoints: THREE.Vector3[] = [
      l2Node ? l2Node.worldPos : new THREE.Vector3(qX, HNSW_TIER_Y[2] + 0.28, qZ),
      l1Node ? l1Node.worldPos : new THREE.Vector3(0.75, HNSW_TIER_Y[1] + 0.28, -0.35),
      l0Node ? l0Node.worldPos : new THREE.Vector3(-0.95, HNSW_TIER_Y[0] + 0.28, 0.65),
    ];

    lastAppliedDimFactor = 0;
    livingActors.syncTargets({
      queryAnchorWorld: beaconTargetPos,
      hopWaypoints,
      topCandidateWorlds,
      isObsidian,
      cutawayEnabled,
    });
  };

  const updateFrame: ArchiveObservatoryController['updateFrame'] = (
    dt,
    elapsedSec,
    paused,
    choreography,
  ) => {
    const t = paused ? 0 : elapsedSec;
    const activeFrame = choreography ?? defaultChoreography;
    sectionController.update(dt, 9.0);

    // Smoothly glide Query Beacon toward active semantic anchor (zero allocations)
    const lerpAlpha = 1 - Math.exp(-7.5 * dt);
    beaconGroup.position.lerp(beaconTargetPos, lerpAlpha);
    if (!paused) {
      beaconCore.rotation.y = elapsedSec * 0.72;
      beaconRingA.rotation.z = elapsedSec * 0.85;
      beaconRingA.rotation.x = Math.sin(elapsedSec * 0.6) * 0.45;
      beaconRingB.rotation.y = -elapsedSec * 0.65;
      if (poisonGroup.visible) {
        poisonCoreMesh.rotation.y = elapsedSec * 1.1;
        poisonLockRing.rotation.z = -elapsedSec * 0.9;
      }
      for (let i = 0; i < elevationRings.length; i++) {
        elevationRings[i].rotation.z = elapsedSec * (i % 2 === 0 ? 0.75 : -0.65);
      }
    }

    // Phase 3 Cross-Encoder Rerank emphasis: subtly recede low-score nodes while Top-3 shine
    if (
      mappedNodes.length > 0 &&
      Math.abs(activeFrame.nonTopKDimFactor - lastAppliedDimFactor) > 0.03
    ) {
      lastAppliedDimFactor = activeFrame.nonTopKDimFactor;
      for (let idx = 0; idx < mappedNodes.length; idx++) {
        const m = mappedNodes[idx];
        const isTop3 = m.node.rank !== null && m.node.rank <= 3 && !m.node.quarantined;
        const dimMult = isTop3 ? 1 + lastAppliedDimFactor * 0.14 : 1 - lastAppliedDimFactor * 0.42;
        dimDummy.position.copy(m.worldPos);
        dimDummy.rotation.set(0, idx * 0.65, 0);
        dimDummy.scale.setScalar(m.scale * dimMult);
        dimDummy.updateMatrix();
        chunkInstancedMesh.setMatrixAt(idx, dimDummy.matrix);
      }
      chunkInstancedMesh.instanceMatrix.needsUpdate = true;
    }

    // Update Wave 18 Living World Actors (Architect, Console, Probe, Cosine Beams & Citation Seal)
    livingActors.update(dt, elapsedSec, paused, activeFrame);

    // Update all 5 active custom GLSL shader time uniforms
    for (let i = 0; i < strataGlassMaterials.length; i++) {
      strataGlassMaterials[i].uniforms.uTime.value = t;
    }
    for (let i = 0; i < rrfBeamMaterials.length; i++) {
      rrfBeamMaterials[i].uniforms.uTime.value = t;
    }
    spotlightMat.uniforms.uTime.value = t;
    airlockMat.uniforms.uTime.value = t;
    poisonDomeMat.uniforms.uTime.value = t;

    // Gentle hover rotation on internal vault entailment spindle & gyro rings
    if (currentLightingMode === 'obsidian' || !oakDeckMesh.visible) {
      coreSpindle.rotation.y = t * 0.45;
      vaultGyroA.rotation.z = t * 0.65;
      vaultGyroB.rotation.y = -t * 0.52;
    }
  };

  return {
    scene,
    hitInstancedMesh: chunkInstancedMesh,
    poisonHitMesh,
    sectionController,
    getMappedNodes: () => mappedNodes,
    syncState,
    updateFrame,
    dispose: () => {
      livingActors.dispose();
      clearDynamicGroup();
      for (const stack of pbrStacks) stack.dispose();
    },
  };
}
