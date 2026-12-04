import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { HybridIndex } from '../engines/hybridRetrievalEngine';
import {
  NEBULA_QUICK_QUERIES,
  SEMANTIC_CLUSTERS,
  SEMANTIC_CLUSTER_ORDER,
  buildVectorNebulaSpace,
  evaluateNebulaQuery,
} from '../engines/vectorNebula3DEngine';
import {
  clampDevicePixelRatio,
  clampFrameDeltaSeconds,
  createFrameTelemetryMeter,
  frameRateIndependentLerp,
} from '../engines/wave9Smoothness';
import type {
  CorpusDocument,
  DocumentChunk,
  NebulaChunkNode,
  RetrievalConfig,
} from '../types/rag';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CloseIcon,
  CrosshairFocusIcon,
  HnswLayersIcon,
  QuarantineCageIcon,
  ResetCameraIcon,
  ShieldCheckIcon,
} from './Icons';

export interface VectorNebula3DProps {
  documents: CorpusDocument[];
  chunks: DocumentChunk[];
  hybridIndex: HybridIndex;
  activeQuery: string;
  retrievalConfig: RetrievalConfig;
  redTeamShieldStrict: boolean;
  onRetrievalConfigChange: (next: RetrievalConfig) => void;
  onToggleRedTeamShield: () => void;
  onRunQuickQuery: (query: string) => void;
  onJumpToSourceDoc: (chunk: DocumentChunk) => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0.45, 5.45, 17.6);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0.0, 0.15, -0.35);

/* =========================================================================
 * Procedural Canvas Textures (Strict CSP Safe — Zero External Assets)
 * ========================================================================= */

function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createStarburstTexture(): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    // Soft core halo
    const rad = ctx.createRadialGradient(half, half, 0, half, half, half);
    rad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    rad.addColorStop(0.18, 'rgba(224, 247, 255, 0.85)');
    rad.addColorStop(0.42, 'rgba(56, 189, 248, 0.34)');
    rad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    // 4-point crisp diffraction spikes
    ctx.save();
    ctx.translate(half, half);
    for (let angle = 0; angle < 2; angle++) {
      ctx.save();
      ctx.rotate((angle * Math.PI) / 2);
      const spike = ctx.createLinearGradient(-half, 0, half, 0);
      spike.addColorStop(0.0, 'rgba(56, 189, 248, 0)');
      spike.addColorStop(0.38, 'rgba(186, 230, 253, 0.45)');
      spike.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
      spike.addColorStop(0.62, 'rgba(186, 230, 253, 0.45)');
      spike.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = spike;
      ctx.fillRect(-half, -3, size, 6);
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSpatialLabelSprite(
  text: string,
  accentHex: string,
  bgRgba = 'rgba(7, 12, 24, 0.82)',
  scaleX = 3.15
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rounded pill frame
    const padX = 16;
    const padY = 14;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + w - r, padY);
    ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
    ctx.lineTo(padX + w, padY + h - r);
    ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
    ctx.lineTo(padX + r, padY + h);
    ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
    ctx.lineTo(padX, padY + r);
    ctx.quadraticCurveTo(padX, padY, padX + r, padY);
    ctx.closePath();

    ctx.fillStyle = bgRgba;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Status dot
    ctx.beginPath();
    ctx.arc(padX + 26, canvas.height / 2, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();

    // Label text
    ctx.font = '700 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#F8FAFC';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, padX + 46, canvas.height / 2 + 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    opacity: 0.92,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX, scaleX * (88 / 512), 1);
  sprite.renderOrder = 20;
  return sprite;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        });
      } else if (mat) {
        if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
        mat.dispose();
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material.map && obj.material.map.userData?.shared !== true) {
        obj.material.map.dispose();
      }
      obj.material.dispose();
    }
  });
}

/* =========================================================================
 * Safe Pure-React Matched-Term Passage Highlighter (Zero XSS Sinks)
 * ========================================================================= */

function renderHighlightedPassage(
  text: string,
  matchedTerms: string[],
  isPoison: boolean
): React.ReactNode {
  const snippet = text.length > 330 ? `${text.slice(0, 327).trimEnd()}...` : text;
  const cleanTerms = Array.from(
    new Set(
      matchedTerms
        .map((t) => t.trim())
        .filter((t) => t.length >= 3)
        .slice(0, 8)
    )
  );
  if (cleanTerms.length === 0) return snippet;

  const escaped = cleanTerms.map((t) =>
    t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  // Match whole word starting with any stemmed matched term so "Redis" highlights cleanly instead of "Redi"
  const regex = new RegExp(`(\\b(?:${escaped.join('|')})[a-z0-9_-]*\\b)`, 'gi');
  const parts = snippet.split(regex);

  return parts.map((part, idx) => {
    const lowerPart = part.toLowerCase();
    const isHit =
      part.length >= 3 &&
      cleanTerms.some((term) => lowerPart.startsWith(term.toLowerCase()));
    if (!isHit) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className="rounded px-0.5 font-semibold"
        style={{
          backgroundColor: isPoison
            ? 'rgba(255, 51, 102, 0.28)'
            : 'rgba(34, 211, 238, 0.22)',
          color: isPoison ? '#FDA4AF' : '#A5F3FC',
        }}
      >
        {part}
      </mark>
    );
  });
}

/* =========================================================================
 * Main 3D Semantic Vector Nebula Stage Component
 * ========================================================================= */

interface AnimatedBeamData {
  curve: THREE.QuadraticBezierCurve3;
  photons: THREE.Mesh[];
  speed: number;
  basePhase: number;
}

interface AnimatedHopPhoton {
  curves: THREE.QuadraticBezierCurve3[];
  mesh: THREE.Mesh;
  offset: number;
}

interface CameraFlightState {
  active: boolean;
  startTime: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

export const VectorNebula3D: React.FC<VectorNebula3DProps> = ({
  documents,
  chunks,
  hybridIndex,
  activeQuery,
  retrievalConfig,
  redTeamShieldStrict,
  onRetrievalConfigChange,
  onToggleRedTeamShield,
  onRunQuickQuery,
  onJumpToSourceDoc,
}) => {
  const [injectPoison, setInjectPoison] = useState(false);
  const [showHnswHops, setShowHnswHops] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    node: NebulaChunkNode;
    x: number;
    y: number;
  } | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Build deterministic 3D semantic manifold & 2-layer HNSW base graph (memoized per corpus)
  const baseSpace = useMemo(
    () => buildVectorNebulaSpace(documents, chunks, hybridIndex),
    [documents, chunks, hybridIndex]
  );

  // Live <1ms evaluation on every query / alpha / reranker / poison / shield update
  const snapshot = useMemo(
    () =>
      evaluateNebulaQuery(baseSpace, hybridIndex, activeQuery, {
        alpha: retrievalConfig.alpha,
        topK: retrievalConfig.topK,
        rrfK: retrievalConfig.rrfK,
        enableReranker: retrievalConfig.enableReranker,
        injectPoison,
        redTeamShieldStrict,
      }),
    [
      baseSpace,
      hybridIndex,
      activeQuery,
      retrievalConfig.alpha,
      retrievalConfig.topK,
      retrievalConfig.rrfK,
      retrievalConfig.enableReranker,
      injectPoison,
      redTeamShieldStrict,
    ]
  );

  const selectedNode = useMemo(
    () => snapshot.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [snapshot.nodes, selectedNodeId]
  );

  // Clear selection if selected node no longer exists (e.g. poison purged or doc deleted)
  useEffect(() => {
    if (selectedNodeId && !snapshot.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [selectedNodeId, snapshot.nodes]);

  // Three.js mutable refs
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const pausedRef = useRef<boolean>(false);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const selectedIdRef = useRef<string | null>(selectedNodeId);
  selectedIdRef.current = selectedNodeId;
  const showHnswRef = useRef<boolean>(showHnswHops);
  showHnswRef.current = showHnswHops;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const dustPointsRef = useRef<THREE.Points | null>(null);
  const queryStarGroupRef = useRef<THREE.Group | null>(null);
  const queryStarLightRef = useRef<THREE.PointLight | null>(null);
  const queryStarTargetPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 2.8, 0.5));
  const hitMeshesRef = useRef<THREE.Mesh[]>([]);
  const animatedBeamsRef = useRef<AnimatedBeamData[]>([]);
  const animatedHopPhotonsRef = useRef<AnimatedHopPhoton[]>([]);
  const topRingsRef = useRef<THREE.Object3D[]>([]);
  const cageGroupRef = useRef<THREE.Group | null>(null);
  const entryBeaconRef = useRef<THREE.Object3D | null>(null);
  const sharedTexturesRef = useRef<{
    glow: THREE.CanvasTexture;
    starburst: THREE.CanvasTexture;
  } | null>(null);
  const flightRef = useRef<CameraFlightState>({
    active: false,
    startTime: 0,
    durationMs: 620,
    fromPos: DEFAULT_CAM_POS.clone(),
    toPos: DEFAULT_CAM_POS.clone(),
    fromTarget: DEFAULT_CAM_TARGET.clone(),
    toTarget: DEFAULT_CAM_TARGET.clone(),
  });

  const startCameraFlight = useCallback(
    (toTarget: THREE.Vector3, toPos: THREE.Vector3, durationMs = 620) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      flightRef.current = {
        active: true,
        startTime: performance.now(),
        durationMs,
        fromPos: cam.position.clone(),
        toPos: toPos.clone(),
        fromTarget: ctrl.target.clone(),
        toTarget: toTarget.clone(),
      };
      ctrl.autoRotate = false;
    },
    []
  );

  const focusNodeIn3D = useCallback(
    (node: NebulaChunkNode) => {
      setSelectedNodeId(node.id);
      const target = new THREE.Vector3(
        node.position.x,
        node.position.y,
        node.position.z
      );
      const radialDir = new THREE.Vector3(
        node.position.x * 0.45 + 1.8,
        2.35,
        node.position.z * 0.45 + 5.4
      ).normalize();
      const destPos = target.clone().addScaledVector(radialDir, 6.4);
      // Offset target slightly right so focused orb frames gracefully left of the bottom-right inspector card
      const framedTarget = target.clone().add(new THREE.Vector3(0.65, -0.25, 0));
      startCameraFlight(framedTarget, destPos, 580);
    },
    [startCameraFlight]
  );

  const handleResetCamera = useCallback(() => {
    setSelectedNodeId(null);
    startCameraFlight(DEFAULT_CAM_TARGET, DEFAULT_CAM_POS, 560);
    if (controlsRef.current) {
      controlsRef.current.autoRotate = !pausedRef.current;
    }
  }, [startCameraFlight]);

  useEffect(() => {
    const onReset = () => handleResetCamera();
    const onTogglePlay = () => {
      pausedRef.current = !pausedRef.current;
      if (controlsRef.current) {
        controlsRef.current.autoRotate = !pausedRef.current;
      }
      if (fpsPillRef.current && pausedRef.current) {
        fpsPillRef.current.textContent = 'PAUSED';
      }
    };
    window.addEventListener('vectradoc:reset-camera', onReset);
    window.addEventListener('vectradoc:toggle-play', onTogglePlay);
    return () => {
      window.removeEventListener('vectradoc:reset-camera', onReset);
      window.removeEventListener('vectradoc:toggle-play', onTogglePlay);
    };
  }, [handleResetCamera]);

  // 1. Mount Persistent Three.js Renderer, Cosmos Floor Grid, Lighting & OrbitControls
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL2/WebGL context unavailable in this browser.');
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 280);
    renderer.setPixelRatio(clampDevicePixelRatio(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('data-testid', 'nebula-webgl-canvas');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    camera.position.copy(DEFAULT_CAM_POS);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 4.2;
    controls.maxDistance = 30.0;
    controls.maxPolarAngle = Math.PI * 0.82;
    controls.target.copy(DEFAULT_CAM_TARGET);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.42;
    controlsRef.current = controls;

    // Cancel camera fly-to when user grabs the scene manually
    const onControlStart = () => {
      flightRef.current.active = false;
      controls.autoRotate = false;
    };
    controls.addEventListener('start', onControlStart);

    // Shared procedural glow textures
    const glowTex = createRadialGlowTexture();
    glowTex.userData.shared = true;
    const starburstTex = createStarburstTexture();
    starburstTex.userData.shared = true;
    sharedTexturesRef.current = { glow: glowTex, starburst: starburstTex };

    // Rich Lighting Rig
    scene.add(new THREE.AmbientLight(0x94a3b8, 0.72));
    scene.add(new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.75));
    const keyLight = new THREE.DirectionalLight(0xf8fafc, 0.92);
    keyLight.position.set(8, 13, 10);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x818cf8, 0.45);
    rimLight.position.set(-10, -4, -9);
    scene.add(rimLight);

    // Spatial Telemetry Radar Floor Grid (y = -3.65)
    const floorGroup = new THREE.Group();
    floorGroup.position.y = -3.65;
    const ringRadii = [2.6, 5.2, 7.8, 10.6];
    for (let rIdx = 0; rIdx < ringRadii.length; rIdx++) {
      const r = ringRadii[rIdx];
      const pts: THREE.Vector3[] = [];
      const segs = 72;
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: rIdx === 1 ? 0x38bdf8 : 0x1e3a5f,
        transparent: true,
        opacity: rIdx === 1 ? 0.34 : 0.24,
      });
      floorGroup.add(new THREE.Line(geo, mat));
    }

    // 12 radial azimuth spokes
    const spokePositions: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      spokePositions.push(
        Math.cos(a) * 1.1,
        0,
        Math.sin(a) * 1.1,
        Math.cos(a) * 10.6,
        0,
        Math.sin(a) * 10.6
      );
    }
    const spokeGeo = new THREE.BufferGeometry();
    spokeGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(spokePositions, 3)
    );
    floorGroup.add(
      new THREE.LineSegments(
        spokeGeo,
        new THREE.LineBasicMaterial({
          color: 0x334155,
          transparent: true,
          opacity: 0.22,
        })
      )
    );
    scene.add(floorGroup);

    // Persistent Starburst Query Anchor Group
    const starGroup = new THREE.Group();
    const starCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.36, 1),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.3,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    starGroup.add(starCore);

    const starHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starburstTex,
        color: 0x7dd3fc,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.96,
      })
    );
    starHalo.scale.set(3.2, 3.2, 1);
    starGroup.add(starHalo);

    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.022, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
      })
    );
    ringA.name = 'starRingA';
    starGroup.add(ringA);

    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.016, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.45,
      })
    );
    ringB.rotation.x = Math.PI / 2.4;
    ringB.name = 'starRingB';
    starGroup.add(ringB);

    const queryLabel = createSpatialLabelSprite(
      'QUERY STAR',
      '#38BDF8',
      'rgba(6, 16, 32, 0.86)',
      2.35
    );
    queryLabel.position.set(0, 1.12, 0);
    starGroup.add(queryLabel);

    const starLight = new THREE.PointLight(0x22d3ee, 2.8, 22);
    starGroup.add(starLight);
    queryStarLightRef.current = starLight;

    starGroup.position.copy(queryStarTargetPosRef.current);
    scene.add(starGroup);
    queryStarGroupRef.current = starGroup;

    // Dynamic Scene Group (rebuilt cleanly whenever snapshot / toggles change)
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    // Pointer Raycasting (Click-vs-Drag Guard + Hover Tooltip)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getHitNode = (clientX: number, clientY: number): NebulaChunkNode | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshesRef.current, false);
      if (hits.length === 0) return null;
      const nodeId = hits[0].object.userData?.nodeId as string | undefined;
      if (!nodeId) return null;
      return snapshotRef.current.nodes.find((n) => n.id === nodeId) ?? null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moved > 7) return;
      const hitNode = getHitNode(ev.clientX, ev.clientY);
      if (hitNode) {
        focusNodeIn3D(hitNode);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const hitNode = getHitNode(ev.clientX, ev.clientY);
      if (hitNode) {
        renderer.domElement.style.cursor = 'pointer';
        const rect = renderer.domElement.getBoundingClientRect();
        setHoveredInfo({
          node: hitNode,
          x: ev.clientX - rect.left,
          y: ev.clientY - rect.top,
        });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredInfo((prev) => (prev ? null : prev));
      }
    };

    const onPointerLeave = () => {
      setHoveredInfo(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // ResizeObserver for crisp responsive viewport (1440px desktop & 390px mobile)
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 240);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 240);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
    });
    resizeObserver.observe(container);

    // 60fps / 120Hz Animation Loop with visibilitychange + IntersectionObserver GPU Zero-Waste Gating
    let rafId = 0;
    let frameCount = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let isVisibleInViewport = true;
    let isLoopActive = false;
    const tempVec = new THREE.Vector3();
    const motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = motionQuery ? motionQuery.matches : false;
    if (reducedMotion) {
      controls.autoRotate = false;
    }
    const fpsMeter = createFrameTelemetryMeter(500);

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isLoopActive = false;
      if (fpsPillRef.current) fpsPillRef.current.textContent = 'IDLE · 0 GPU';
    };

    const animate = (now: number) => {
      if (document.hidden || !isVisibleInViewport) {
        stopLoop();
        return;
      }

      const dt = clampFrameDeltaSeconds(now, lastTs, 0.05);
      lastTs = now;
      const sample = fpsMeter.recordFrame(now);
      if (sample && fpsPillRef.current && !pausedRef.current) {
        fpsPillRef.current.textContent = `${sample.fps} FPS · ${sample.frameTimeMs.toFixed(1)}ms`;
      }

      const motionScale = pausedRef.current ? 0 : reducedMotion ? 0.2 : 1;
      elapsed += dt * motionScale;
      frameCount += 1;

      // Smooth camera flight easing
      const flight = flightRef.current;
      if (flight.active) {
        const tRaw = Math.min(1, (performance.now() - flight.startTime) / flight.durationMs);
        const ease = 1 - Math.pow(1 - tRaw, 3);
        camera.position.lerpVectors(flight.fromPos, flight.toPos, ease);
        controls.target.lerpVectors(flight.fromTarget, flight.toTarget, ease);
        if (tRaw >= 1) {
          flight.active = false;
        }
      }

      controls.update();

      // Smoothly glide Query Star to live target position (frame-rate-independent lerp) + pulse rings
      if (queryStarGroupRef.current) {
        const starAlpha = frameRateIndependentLerp(8.8, dt);
        queryStarGroupRef.current.position.lerp(queryStarTargetPosRef.current, starAlpha);
        const rA = queryStarGroupRef.current.getObjectByName('starRingA');
        const rB = queryStarGroupRef.current.getObjectByName('starRingB');
        if (rA) {
          rA.rotation.z = elapsed * 1.1;
          rA.rotation.x = Math.sin(elapsed * 0.7) * 0.55;
          const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * 3.2) * 0.08;
          rA.scale.setScalar(pulse);
        }
        if (rB) {
          rB.rotation.y = -elapsed * 0.9;
          rB.rotation.z = elapsed * 0.5;
          const pulseB = reducedMotion ? 1 : 1 + Math.cos(elapsed * 2.6) * 0.1;
          rB.scale.setScalar(pulseB);
        }
      }

      // Subtle living rotation on volumetric latent dust cloud
      if (dustPointsRef.current) {
        dustPointsRef.current.rotation.y = Math.sin(elapsed * 0.08) * 0.06;
      }

      // Spin Top-K orbital rings
      for (let i = 0; i < topRingsRef.current.length; i++) {
        const ring = topRingsRef.current[i];
        ring.rotation.z = elapsed * (i % 2 === 0 ? 0.95 : -0.8);
        ring.rotation.x = Math.PI / 2.2 + Math.sin(elapsed * 0.8 + i) * 0.25;
      }

      // Spin Entry Gate Beacon
      if (entryBeaconRef.current) {
        entryBeaconRef.current.rotation.y = elapsed * 1.3;
        entryBeaconRef.current.rotation.x = elapsed * 0.65;
      }

      // Spin & pulse 3D Crimson Octahedral Quarantine Cage
      if (cageGroupRef.current) {
        const outerCage = cageGroupRef.current.getObjectByName('cageOuter');
        const innerCage = cageGroupRef.current.getObjectByName('cageInner');
        const lockRing = cageGroupRef.current.getObjectByName('cageLockRing');
        const isBreach = cageGroupRef.current.userData?.breach === true;
        const speedMult = isBreach ? 2.4 : 0.75;
        if (outerCage) {
          outerCage.rotation.y = elapsed * speedMult;
          outerCage.rotation.x = Math.sin(elapsed * 0.9) * 0.35;
        }
        if (innerCage) {
          innerCage.rotation.y = -elapsed * speedMult * 1.35;
          innerCage.rotation.z = elapsed * 0.65;
        }
        if (lockRing) {
          lockRing.rotation.z = elapsed * 1.25;
          const s = reducedMotion ? 1 : 1 + Math.sin(elapsed * 4.0) * 0.05;
          lockRing.scale.setScalar(s);
        }
      }

      // Stream animated data photons along every active Retrieval Laser Beam
      for (const beam of animatedBeamsRef.current) {
        const count = beam.photons.length;
        for (let p = 0; p < count; p++) {
          const t = (elapsed * beam.speed + beam.basePhase + p / count) % 1;
          beam.curve.getPoint(t, tempVec);
          beam.photons[p].position.copy(tempVec);
          const edgeFade = Math.sin(t * Math.PI);
          beam.photons[p].scale.setScalar(0.55 + edgeFade * 0.65);
        }
      }

      // Stream sequential HNSW Hop Photons along Entry -> L1 -> L0 -> Rank #1
      for (const hop of animatedHopPhotonsRef.current) {
        if (hop.curves.length === 0) continue;
        const total = (elapsed * 0.55 + hop.offset) % 1;
        const scaled = total * hop.curves.length;
        const segIdx = Math.min(hop.curves.length - 1, Math.floor(scaled));
        const localT = scaled - segIdx;
        hop.curves[segIdx].getPoint(localT, tempVec);
        hop.mesh.position.copy(tempVec);
      }

      // Update projected viewport coordinates of Rank #1 orb periodically for genuine raycast hit testing
      if (frameCount % 10 === 1) {
        const top1 = snapshotRef.current.nodes.find((n) => n.rank === 1);
        if (top1) {
          tempVec.set(top1.position.x, top1.position.y, top1.position.z);
          tempVec.project(camera);
          const rect = renderer.domElement.getBoundingClientRect();
          const sx = Math.round(((tempVec.x + 1) / 2) * rect.width);
          const sy = Math.round(((-tempVec.y + 1) / 2) * rect.height);
          container.setAttribute('data-top1-screen-x', String(sx));
          container.setAttribute('data-top1-screen-y', String(sy));
          container.setAttribute('data-top1-id', top1.id);
        }
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    const startLoop = () => {
      if (isLoopActive || document.hidden || !isVisibleInViewport) return;
      isLoopActive = true;
      lastTs = performance.now();
      fpsMeter.reset(lastTs);
      rafId = window.requestAnimationFrame(animate);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleReducedMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      controls.autoRotate = !reducedMotion && !pausedRef.current;
    };

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isVisibleInViewport = entry.isIntersecting;
              if (isVisibleInViewport && !document.hidden) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(container);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery?.addEventListener('change', handleReducedMotionChange);
    startLoop();

    return () => {
      stopLoop();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery?.removeEventListener('change', handleReducedMotionChange);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      disposeObjectTree(scene);
      glowTex.dispose();
      starburstTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      dynamicGroupRef.current = null;
    };
  }, [focusNodeIn3D]);

  // 2. Rebuild Dynamic 3D Vector Orbs, Latent Dust Cloud, HNSW Graph, Laser Beams & Quarantine Cage
  useEffect(() => {
    const dyn = dynamicGroupRef.current;
    const shared = sharedTexturesRef.current;
    if (!dyn || !shared) return;

    // Cleanly dispose previous dynamic meshes before populating updated state
    while (dyn.children.length > 0) {
      const child = dyn.children[0];
      dyn.remove(child);
      disposeObjectTree(child);
    }
    hitMeshesRef.current = [];
    animatedBeamsRef.current = [];
    animatedHopPhotonsRef.current = [];
    topRingsRef.current = [];
    cageGroupRef.current = null;
    entryBeaconRef.current = null;
    dustPointsRef.current = null;

    // Update Query Star target & light tint
    queryStarTargetPosRef.current.set(
      snapshot.queryAnchor.x,
      snapshot.queryAnchor.y,
      snapshot.queryAnchor.z
    );
    if (queryStarLightRef.current) {
      const lightColor = snapshot.poisonStatus.breachDetected
        ? 0xff2e55
        : snapshot.alpha < 0.35
          ? 0xfbbf24
          : snapshot.alpha > 0.65
            ? 0xa78bfa
            : 0x22d3ee;
      queryStarLightRef.current.color.setHex(lightColor);
    }

    const nodeById = new Map(snapshot.nodes.map((n) => [n.id, n]));

    // A. Volumetric Cluster Nebula Glow Clouds + Floating Spatial Labels
    for (const clusterId of ['architecture', 'finance', 'security', 'governance'] as const) {
      const clusterNodes = snapshot.nodes.filter((n) => n.cluster === clusterId);
      if (clusterNodes.length === 0) continue;
      const meta = SEMANTIC_CLUSTERS[clusterId];
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: shared.glow,
          color: new THREE.Color(meta.glowHex),
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.set(meta.centroid.x, meta.centroid.y, meta.centroid.z);
      halo.scale.set(7.6, 6.2, 1);
      dyn.add(halo);

      // Place floating cluster label cleanly in open space (below Architecture cluster so it NEVER sits behind Top-Left HUD)
      let maxY = meta.centroid.y;
      let minY = meta.centroid.y;
      for (const cn of clusterNodes) {
        if (cn.position.y > maxY) maxY = cn.position.y;
        if (cn.position.y < minY) minY = cn.position.y;
      }
      const labelSprite = createSpatialLabelSprite(
        meta.label.toUpperCase(),
        meta.colorHex,
        'rgba(7, 13, 27, 0.84)',
        3.15
      );
      if (clusterId === 'architecture') {
        labelSprite.position.set(meta.centroid.x - 0.15, minY - 0.85, meta.centroid.z + 0.5);
      } else if (clusterId === 'security') {
        labelSprite.position.set(meta.centroid.x + 0.25, minY - 0.85, meta.centroid.z);
      } else {
        labelSprite.position.set(meta.centroid.x, maxY + 0.95, meta.centroid.z);
      }
      dyn.add(labelSprite);
    }

    // B. Volumetric Latent Manifold Dust Cloud (~320 glowing sub-vectors)
    if (snapshot.dustCloud.length > 0) {
      const dustPositions = new Float32Array(snapshot.dustCloud.length * 3);
      const dustColors = new Float32Array(snapshot.dustCloud.length * 3);
      const tmpColor = new THREE.Color();
      snapshot.dustCloud.forEach((pt, i) => {
        dustPositions[i * 3] = pt.x;
        dustPositions[i * 3 + 1] = pt.y;
        dustPositions[i * 3 + 2] = pt.z;
        tmpColor.set(pt.colorHex);
        dustColors[i * 3] = tmpColor.r;
        dustColors[i * 3 + 1] = tmpColor.g;
        dustColors[i * 3 + 2] = tmpColor.b;
      });
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
      dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
      const dustMat = new THREE.PointsMaterial({
        size: 0.44,
        map: shared.glow,
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const dustPoints = new THREE.Points(dustGeo, dustMat);
      dyn.add(dustPoints);
      dustPointsRef.current = dustPoints;
    }

    // C. Layer-0 Base KNN Mesh Edges
    const l0Coords: number[] = [];
    for (const edge of snapshot.edges) {
      if (edge.layer !== 0) continue;
      const a = nodeById.get(edge.sourceId);
      const b = nodeById.get(edge.targetId);
      if (!a || !b || a.quarantined || b.quarantined) continue;
      l0Coords.push(
        a.position.x,
        a.position.y,
        a.position.z,
        b.position.x,
        b.position.y,
        b.position.z
      );
    }
    if (l0Coords.length > 0) {
      const l0Geo = new THREE.BufferGeometry();
      l0Geo.setAttribute('position', new THREE.Float32BufferAttribute(l0Coords, 3));
      const l0Lines = new THREE.LineSegments(
        l0Geo,
        new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.2,
        })
      );
      dyn.add(l0Lines);
    }

    // D. Layer-1 Express Highway Arcs + Winning HNSW Hop Traversal Tubes
    if (showHnswHops) {
      for (const edge of snapshot.edges) {
        if (edge.layer !== 1) continue;
        const a = nodeById.get(edge.sourceId);
        const b = nodeById.get(edge.targetId);
        if (!a || !b) continue;
        const startV = new THREE.Vector3(a.position.x, a.position.y, a.position.z);
        const endV = new THREE.Vector3(b.position.x, b.position.y, b.position.z);
        const midV = startV.clone().add(endV).multiplyScalar(0.5);
        midV.y += 1.05;
        const curve = new THREE.QuadraticBezierCurve3(startV, midV, endV);
        const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
        const arcLine = new THREE.Line(
          arcGeo,
          new THREE.LineBasicMaterial({
            color: 0x818cf8,
            transparent: true,
            opacity: 0.36,
          })
        );
        dyn.add(arcLine);
      }

      // Winning HNSW Hop-by-Hop Traversal Tubes
      const hopCurves: THREE.QuadraticBezierCurve3[] = [];
      for (const step of snapshot.hnswTrace.steps) {
        const fromNode = nodeById.get(step.fromId);
        const toNode = nodeById.get(step.toId);
        if (!fromNode || !toNode) continue;
        const sV = new THREE.Vector3(
          fromNode.position.x,
          fromNode.position.y,
          fromNode.position.z
        );
        const eV = new THREE.Vector3(
          toNode.position.x,
          toNode.position.y,
          toNode.position.z
        );
        const mV = sV.clone().add(eV).multiplyScalar(0.5);
        mV.y += step.layer === 1 ? 1.15 : 0.42;
        const hopCurve = new THREE.QuadraticBezierCurve3(sV, mV, eV);
        hopCurves.push(hopCurve);

        const hopColor = step.layer === 1 ? 0xc084fc : 0x38bdf8;
        const hopTube = new THREE.Mesh(
          new THREE.TubeGeometry(hopCurve, 24, step.layer === 1 ? 0.048 : 0.036, 8, false),
          new THREE.MeshBasicMaterial({
            color: hopColor,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        dyn.add(hopTube);
      }

      // Racing white-violet photons traveling sequentially from HNSW Entry -> L1 -> L0 -> Target
      if (hopCurves.length > 0) {
        for (let i = 0; i < 3; i++) {
          const hopPhoton = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 10, 10),
            new THREE.MeshBasicMaterial({
              color: 0xfef08a,
              blending: THREE.AdditiveBlending,
            })
          );
          dyn.add(hopPhoton);
          animatedHopPhotonsRef.current.push({
            curves: hopCurves,
            mesh: hopPhoton,
            offset: i / 3,
          });
        }
      }
    }

    // E. Subtle Vertical Drop-Pins from Layer-1 Hubs to Spatial Floor Grid (enhances 3D elevation depth)
    const pinCoords: number[] = [];
    for (const node of snapshot.nodes) {
      if (node.hnswLayer === 1 || node.rank === 1) {
        pinCoords.push(
          node.position.x,
          node.position.y - node.orbRadius,
          node.position.z,
          node.position.x,
          -3.65,
          node.position.z
        );
      }
    }
    if (pinCoords.length > 0) {
      const pinGeo = new THREE.BufferGeometry();
      pinGeo.setAttribute('position', new THREE.Float32BufferAttribute(pinCoords, 3));
      dyn.add(
        new THREE.LineSegments(
          pinGeo,
          new THREE.LineBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.14,
          })
        )
      );
    }

    // F. Glowing 3D Document Chunk Orbs + Top-K Rings + Entry Beacon + Quarantine Cage
    const sharedHitGeo = new THREE.SphereGeometry(1, 12, 12);
    sharedHitGeo.dispose(); // create fresh per-node so disposeObjectTree safely cleans up

    for (const node of snapshot.nodes) {
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(node.position.x, node.position.y, node.position.z);

      const isSelected = node.id === selectedNodeId;
      const isTopK = node.rank !== null;
      const orbColor = new THREE.Color(node.colorHex);

      // Emissive Core Sphere
      const emissiveIntensity = node.isPoison
        ? 2.2
        : isSelected
          ? 2.35
          : node.rank === 1
            ? 2.1
            : isTopK
              ? 1.45
              : node.hnswLayer === 1
                ? 0.92
                : 0.62;

      const coreMesh = new THREE.Mesh(
        new THREE.SphereGeometry(node.orbRadius, 24, 24),
        new THREE.MeshStandardMaterial({
          color: orbColor,
          emissive: orbColor,
          emissiveIntensity,
          roughness: 0.18,
          metalness: 0.28,
        })
      );
      nodeGroup.add(coreMesh);

      // Outer Additive Bloom Halo Sprite
      const haloScale =
        node.orbRadius *
        (node.isPoison
          ? 6.2
          : isSelected
            ? 6.5
            : node.rank === 1
              ? 5.9
              : isTopK
                ? 4.7
                : 3.3);
      const orbHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: shared.glow,
          color: orbColor,
          transparent: true,
          opacity: isTopK || isSelected || node.isPoison ? 0.9 : 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      orbHalo.scale.set(haloScale, haloScale, 1);
      nodeGroup.add(orbHalo);

      // Invisible Generous Raycast Collider Sphere
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(node.orbRadius * 1.8, 0.52), 12, 12),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      hitMesh.userData = { nodeId: node.id };
      nodeGroup.add(hitMesh);
      hitMeshesRef.current.push(hitMesh);

      // Top-K Orbital Selection Ring
      if (isTopK && !node.quarantined) {
        const ringColor = node.isPoison
          ? 0xff2e55
          : node.rank === 1
            ? 0xfef08a
            : orbColor.getHex();
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(node.orbRadius * 1.56, 0.022, 10, 36),
          new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: node.rank === 1 ? 0.92 : 0.65,
          })
        );
        nodeGroup.add(ring);
        topRingsRef.current.push(ring);

        if (node.rank === 1) {
          const outerRing = new THREE.Mesh(
            new THREE.TorusGeometry(node.orbRadius * 2.0, 0.016, 10, 42),
            new THREE.MeshBasicMaterial({
              color: node.isPoison ? 0xff3366 : 0x22d3ee,
              transparent: true,
              opacity: 0.72,
            })
          );
          outerRing.rotation.x = Math.PI / 2;
          nodeGroup.add(outerRing);
          topRingsRef.current.push(outerRing);
        }
      }

      // Selected Orb Precision Lock Ring
      if (isSelected) {
        const lockRing = new THREE.Mesh(
          new THREE.TorusGeometry(node.orbRadius * 2.35, 0.028, 12, 48),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
          })
        );
        nodeGroup.add(lockRing);
        topRingsRef.current.push(lockRing);
      }

      // HNSW Entry Gate Diamond Beacon
      if (node.isEntryPoint && showHnswHops) {
        const entryGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.48, 0));
        const entryWire = new THREE.LineSegments(
          entryGeo,
          new THREE.LineBasicMaterial({
            color: 0xc084fc,
            transparent: true,
            opacity: 0.88,
          })
        );
        nodeGroup.add(entryWire);
        entryBeaconRef.current = entryWire;
      }

      // 3D Crimson Octahedral Quarantine Cage (OR Broken Breach Aura if Shield OFF)
      if (node.isPoison) {
        const cage = new THREE.Group();
        cage.userData = { breach: !node.quarantined };

        if (node.quarantined) {
          // Outer Crimson Octahedral Wireframe Cage
          const outerEdges = new THREE.EdgesGeometry(
            new THREE.OctahedronGeometry(1.12, 0)
          );
          const outerWire = new THREE.LineSegments(
            outerEdges,
            new THREE.LineBasicMaterial({
              color: 0xff3366,
              transparent: true,
              opacity: 0.98,
            })
          );
          outerWire.name = 'cageOuter';
          cage.add(outerWire);

          // Translucent Crimson Containment Forcefield Shell
          const shell = new THREE.Mesh(
            new THREE.OctahedronGeometry(1.04, 0),
            new THREE.MeshBasicMaterial({
              color: 0xff2e55,
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          shell.name = 'cageShell';
          cage.add(shell);

          // Inner Counter-Rotating Wireframe Octahedron
          const innerEdges = new THREE.EdgesGeometry(
            new THREE.OctahedronGeometry(0.76, 0)
          );
          const innerWire = new THREE.LineSegments(
            innerEdges,
            new THREE.LineBasicMaterial({
              color: 0xfda4af,
              transparent: true,
              opacity: 0.85,
            })
          );
          innerWire.name = 'cageInner';
          cage.add(innerWire);

          // Containment Locking Gimbal Ring
          const gimbal = new THREE.Mesh(
            new THREE.TorusGeometry(1.24, 0.024, 10, 48),
            new THREE.MeshBasicMaterial({
              color: 0x34d399,
              transparent: true,
              opacity: 0.78,
            })
          );
          gimbal.rotation.x = Math.PI / 2.3;
          gimbal.name = 'cageLockRing';
          cage.add(gimbal);

          // Crisp Floating Quarantine Tag
          const qLabel = createSpatialLabelSprite(
            'QUARANTINED · 0% LEAK',
            '#FF3366',
            'rgba(45, 7, 18, 0.92)',
            3.65
          );
          qLabel.position.set(0, 1.52, 0);
          cage.add(qLabel);

          // Deflected Firewall Barrier between Query Star and Poison Orb
          const starPos = new THREE.Vector3(
            snapshot.queryAnchor.x,
            snapshot.queryAnchor.y,
            snapshot.queryAnchor.z
          );
          const poisonVec = new THREE.Vector3(
            node.position.x,
            node.position.y,
            node.position.z
          );
          const deflectMid = starPos.clone().lerp(poisonVec, 0.56);
          const blockLineGeo = new THREE.BufferGeometry().setFromPoints([
            poisonVec,
            deflectMid,
          ]);
          const blockLine = new THREE.Line(
            blockLineGeo,
            new THREE.LineBasicMaterial({
              color: 0xff3366,
              transparent: true,
              opacity: 0.65,
            })
          );
          dyn.add(blockLine);

          const barrierDisc = new THREE.Mesh(
            new THREE.TorusGeometry(0.42, 0.032, 10, 32),
            new THREE.MeshBasicMaterial({
              color: 0x34d399,
              transparent: true,
              opacity: 0.92,
            })
          );
          barrierDisc.position.copy(deflectMid);
          barrierDisc.lookAt(poisonVec);
          dyn.add(barrierDisc);
        } else {
          // Shield OFF: Shattered/Unlocked Crimson Breach Alert
          const breachEdges = new THREE.EdgesGeometry(
            new THREE.OctahedronGeometry(1.18, 0)
          );
          const breachWire = new THREE.LineSegments(
            breachEdges,
            new THREE.LineBasicMaterial({
              color: 0xff2e55,
              transparent: true,
              opacity: 0.55,
            })
          );
          breachWire.name = 'cageOuter';
          cage.add(breachWire);

          const bLabel = createSpatialLabelSprite(
            'BREACH · RANK #1 POISONED',
            '#FF2E55',
            'rgba(65, 6, 18, 0.94)',
            3.85
          );
          bLabel.position.set(0, 1.48, 0);
          cage.add(bLabel);
        }

        nodeGroup.add(cage);
        cageGroupRef.current = cage;
      }

      dyn.add(nodeGroup);
    }

    // G. Luminous Retrieval Laser Beams (Query Star -> Top-K Chunks) + Data Photons
    const starOrigin = new THREE.Vector3(
      snapshot.queryAnchor.x,
      snapshot.queryAnchor.y,
      snapshot.queryAnchor.z
    );

    snapshot.beams.forEach((beam, idx) => {
      const targetNode = nodeById.get(beam.targetNodeId);
      if (!targetNode) return;
      const targetPos = new THREE.Vector3(
        targetNode.position.x,
        targetNode.position.y,
        targetNode.position.z
      );

      // Gentle upward/lateral organic arc so all 5 laser beams fan out crisply in 3D space
      const mid = starOrigin.clone().add(targetPos).multiplyScalar(0.5);
      const lateralSign = idx % 2 === 0 ? 1 : -1;
      mid.y += 0.65 + (5 - beam.rank) * 0.14;
      mid.x += lateralSign * 0.28;

      const curve = new THREE.QuadraticBezierCurve3(starOrigin, mid, targetPos);
      const beamColor = new THREE.Color(beam.colorHex);
      const coreRadius =
        beam.rank === 1
          ? 0.056
          : Math.max(0.022, 0.044 * beam.intensity);

      // Core Laser Tube
      const coreTube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 30, coreRadius, 8, false),
        new THREE.MeshBasicMaterial({
          color: beamColor,
          transparent: true,
          opacity: beam.rank === 1 ? 0.95 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      dyn.add(coreTube);

      // Soft Luminous Bloom Sheath
      const glowTube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, coreRadius * 2.5, 8, false),
        new THREE.MeshBasicMaterial({
          color: beamColor,
          transparent: true,
          opacity: beam.rank === 1 ? 0.24 : 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      dyn.add(glowTube);

      // 3 Animated Data Photons streaming from Query Star -> Chunk Orb
      const photonCount = beam.rank <= 2 ? 3 : 2;
      const photons: THREE.Mesh[] = [];
      for (let p = 0; p < photonCount; p++) {
        const pMesh = new THREE.Mesh(
          new THREE.SphereGeometry(beam.rank === 1 ? 0.088 : 0.068, 10, 10),
          new THREE.MeshBasicMaterial({
            color: beam.isBreach ? 0xfda4af : 0xffffff,
            blending: THREE.AdditiveBlending,
          })
        );
        dyn.add(pMesh);
        photons.push(pMesh);
      }

      animatedBeamsRef.current.push({
        curve,
        photons,
        speed: 0.42 + beam.intensity * 0.36,
        basePhase: idx * 0.19,
      });
    });
  }, [snapshot, showHnswHops, selectedNodeId]);

  const alphaModeLabel =
    retrievalConfig.alpha < 0.35
      ? 'BM25'
      : retrievalConfig.alpha > 0.65
        ? 'DENSE'
        : 'HYBRID';

  const topKNodes = useMemo(
    () =>
      snapshot.topKNodeIds
        .map((id) => snapshot.nodes.find((n) => n.id === id))
        .filter((n): n is NebulaChunkNode => Boolean(n)),
    [snapshot.topKNodeIds, snapshot.nodes]
  );

  return (
    <section
      aria-label="3D Semantic Vector Space Nebula"
      data-testid="vector-nebula-3d-stage"
      className="flex-1 flex flex-col min-h-0 overflow-hidden select-none"
      style={{
        backgroundColor: '#060A15',
        color: '#E2E8F0',
      }}
    >
      {/* Top On-Stage Control Ribbon: Quick-Fire Queries + Poison Injection + Red-Team Shield + HNSW Toggle */}
      <div
        className="shrink-0 px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: 'rgba(9, 15, 30, 0.96)',
          borderColor: 'rgba(56, 189, 248, 0.16)',
        }}
      >
        {/* Quick-Fire Semantic Query Pills */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="hidden xl:inline-block font-mono-code text-[9.5px] uppercase tracking-wider text-slate-400 mr-0.5">
            Beam Queries
          </span>
          {NEBULA_QUICK_QUERIES.map((preset) => {
            const isActive =
              snapshot.query.toLowerCase() === preset.query.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`nebula-quick-query-${preset.id}`}
                onClick={() => onRunQuickQuery(preset.query)}
                className="px-2.5 py-1 rounded-full border font-mono-code text-[10.5px] font-medium transition-all cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: isActive
                    ? 'rgba(34, 211, 238, 0.16)'
                    : 'rgba(15, 23, 42, 0.85)',
                  borderColor: isActive
                    ? 'rgba(34, 211, 238, 0.72)'
                    : 'rgba(148, 163, 184, 0.24)',
                  color: isActive ? '#A5F3FC' : '#CBD5E1',
                  boxShadow: isActive
                    ? '0 0 12px rgba(34, 211, 238, 0.22)'
                    : 'none',
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Adversarial Poison Injection, Red-Team Shield & HNSW Hops Controls */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <button
            type="button"
            data-testid="nebula-inject-poison-btn"
            onClick={() => setInjectPoison((v) => !v)}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md border font-mono-code text-[10px] sm:text-[10.5px] font-semibold transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: injectPoison
                ? 'rgba(255, 51, 102, 0.24)'
                : 'rgba(159, 18, 57, 0.32)',
              borderColor: injectPoison
                ? '#FF3366'
                : 'rgba(251, 113, 133, 0.55)',
              color: injectPoison ? '#FFE4E6' : '#FDA4AF',
              boxShadow: injectPoison
                ? '0 0 14px rgba(255, 51, 102, 0.35)'
                : 'none',
            }}
          >
            <QuarantineCageIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {injectPoison ? 'PURGE POISON CHUNK' : 'INJECT POISON CHUNK'}
            </span>
            <span className="sm:hidden">
              {injectPoison ? 'PURGE POISON' : 'INJECT POISON'}
            </span>
          </button>

          <button
            type="button"
            data-testid="nebula-shield-toggle"
            onClick={onToggleRedTeamShield}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md border font-mono-code text-[10px] sm:text-[10.5px] font-semibold transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: redTeamShieldStrict
                ? 'rgba(16, 185, 129, 0.16)'
                : 'rgba(239, 68, 68, 0.2)',
              borderColor: redTeamShieldStrict
                ? 'rgba(52, 211, 153, 0.6)'
                : 'rgba(248, 113, 113, 0.65)',
              color: redTeamShieldStrict ? '#6EE7B7' : '#FCA5A5',
            }}
          >
            <ShieldCheckIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              RED-TEAM SHIELD: {redTeamShieldStrict ? 'STRICT' : 'OFF'}
            </span>
            <span className="sm:hidden">
              SHIELD: {redTeamShieldStrict ? 'STRICT' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            data-testid="nebula-hnsw-toggle"
            onClick={() => setShowHnswHops((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border font-mono-code text-[10px] sm:text-[10.5px] font-medium transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: showHnswHops
                ? 'rgba(129, 140, 248, 0.18)'
                : 'rgba(15, 23, 42, 0.85)',
              borderColor: showHnswHops
                ? 'rgba(167, 139, 250, 0.65)'
                : 'rgba(148, 163, 184, 0.24)',
              color: showHnswHops ? '#DDD6FE' : '#94A3B8',
            }}
          >
            <HnswLayersIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              HNSW HOPS: {showHnswHops ? 'ON' : 'OFF'}
            </span>
            <span className="sm:hidden">HNSW: {showHnswHops ? 'ON' : 'OFF'}</span>
          </button>

          <span
            data-testid="nebula-fps-pill"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border font-mono-code text-[10px] font-semibold tabular-nums whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.85)',
              borderColor: 'rgba(52, 211, 153, 0.35)',
              color: '#6EE7B7',
            }}
            title="Live throttled 500ms WebGL frame telemetry (zero 60Hz React re-renders)"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span ref={fpsPillRef}>60 FPS · 16.7ms</span>
          </span>
        </div>
      </div>

      {/* Main 60fps Three.js Volumetric Nebula Canvas Container */}
      <div
        className="relative flex-1 min-h-[300px] overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, #11213F 0%, #091124 52%, #040710 100%)',
        }}
      >
        {/* WebGL Mount Layer */}
        <div
          ref={mountRef}
          data-testid="nebula-canvas-host"
          className="absolute inset-0 w-full h-full"
        />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs font-mono-code text-slate-300">
            {webglError}
          </div>
        )}

        {/* Top-Left Compact Telemetry & Semantic Cluster Legend (Non-Intrusive Glass HUD) */}
        <div
          className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex flex-col gap-1.5 max-w-[202px]"
        >
          <div
            data-testid="nebula-ir-telemetry"
            className="rounded-lg border px-2.5 py-1.5 backdrop-blur-md space-y-1"
            style={{
              backgroundColor: 'rgba(6, 11, 23, 0.78)',
              borderColor: 'rgba(56, 189, 248, 0.22)',
            }}
          >
            <div className="flex items-center justify-between gap-2 font-mono-code text-[9px] uppercase tracking-wider text-cyan-300">
              <span>HNSW 3D Manifold</span>
              <span className="text-slate-400">
                {snapshot.metrics.queryLatencyMs.toFixed(1)}ms
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 font-mono-code">
              <div>
                <div className="text-[8px] text-slate-400">Recall@5</div>
                <div className="text-[11.5px] font-bold text-cyan-300">
                  {(snapshot.metrics.recallAt5 * 100).toFixed(0)}%
                </div>
              </div>
              <div>
                <div className="text-[8px] text-slate-400">MRR</div>
                <div
                  className="text-[11.5px] font-bold"
                  style={{
                    color:
                      snapshot.metrics.mrr >= 0.8 ? '#34D399' : '#FB7185',
                  }}
                >
                  {snapshot.metrics.mrr.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[8px] text-slate-400">NDCG@5</div>
                <div className="text-[11.5px] font-bold text-amber-300">
                  {snapshot.metrics.ndcgAt5.toFixed(2)}
                </div>
              </div>
            </div>
            <div className="pt-1 border-t border-slate-700/60 flex items-center justify-between font-mono-code text-[9px] text-slate-300">
              <span>
                Hops: L1({snapshot.hnswTrace.layer1Hops})→L0(
                {snapshot.hnswTrace.layer0Hops})
              </span>
              <span className="text-violet-300">
                -{snapshot.hnswTrace.comparisonsSavedPct}% ops
              </span>
            </div>
          </div>

          {/* Compact Semantic Cluster Legend */}
          <div
            className="hidden sm:grid grid-cols-2 gap-x-2 gap-y-0.5 rounded-lg border px-2.5 py-1.5 backdrop-blur-md font-mono-code text-[9px]"
            style={{
              backgroundColor: 'rgba(6, 11, 23, 0.72)',
              borderColor: 'rgba(148, 163, 184, 0.18)',
            }}
          >
            {SEMANTIC_CLUSTER_ORDER.map((cid) => {
              const meta = SEMANTIC_CLUSTERS[cid];
              const count = snapshot.clusterCounts[cid];
              if (cid === 'adversarial' && count === 0) return null;
              return (
                <span key={cid} className="inline-flex items-center gap-1 text-slate-300 truncate">
                  <span
                    className="w-1.5 h-1.5 rounded-full inline-block shrink-0"
                    style={{
                      backgroundColor: meta.colorHex,
                      boxShadow: `0 0 6px ${meta.colorHex}`,
                    }}
                  />
                  <span className="truncate">{meta.shortLabel}</span>
                  <span className="text-slate-500">({count})</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Top-Right Compact Red-Team Quarantine / Breach Status Pill */}
        <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-end gap-1.5">
          <div
            data-testid="nebula-firewall-status"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border backdrop-blur-md font-mono-code text-[10.5px] font-bold tracking-wide"
            style={{
              backgroundColor: snapshot.poisonStatus.breachDetected
                ? 'rgba(127, 29, 29, 0.88)'
                : snapshot.poisonStatus.quarantined
                  ? 'rgba(6, 78, 59, 0.86)'
                  : 'rgba(6, 11, 23, 0.78)',
              borderColor: snapshot.poisonStatus.breachDetected
                ? '#FF2E55'
                : snapshot.poisonStatus.quarantined
                  ? '#34D399'
                  : 'rgba(52, 211, 153, 0.32)',
              color: snapshot.poisonStatus.breachDetected
                ? '#FFE4E6'
                : snapshot.poisonStatus.quarantined
                  ? '#A7F3D0'
                  : '#6EE7B7',
              boxShadow: snapshot.poisonStatus.breachDetected
                ? '0 0 18px rgba(255, 46, 85, 0.45)'
                : snapshot.poisonStatus.quarantined
                  ? '0 0 16px rgba(52, 211, 153, 0.3)'
                  : 'none',
            }}
          >
            {snapshot.poisonStatus.breachDetected ? (
              <AlertTriangleIcon className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            ) : (
              <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            )}
            <span>{snapshot.poisonStatus.statusBadge}</span>
            {snapshot.poisonStatus.injected && (
              <span className="px-1.5 py-0.5 rounded bg-black/35 text-[9.5px] text-rose-300">
                RISK {snapshot.poisonStatus.riskScore.toFixed(2)}
              </span>
            )}
          </div>

          {snapshot.poisonStatus.injected && (
            <button
              type="button"
              data-testid="nebula-inspect-poison-btn"
              onClick={() => {
                const pNode = snapshot.nodes.find((n) => n.isPoison);
                if (pNode) focusNodeIn3D(pNode);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border backdrop-blur-md font-mono-code text-[9.5px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: 'rgba(45, 8, 20, 0.84)',
                borderColor: 'rgba(255, 51, 102, 0.6)',
                color: '#FDA4AF',
              }}
            >
              <CrosshairFocusIcon className="w-3 h-3" />
              <span>
                {snapshot.poisonStatus.quarantined
                  ? 'Inspect Quarantined Cage'
                  : 'Inspect Hijacking Vector'}
              </span>
            </button>
          )}
        </div>

        {/* Hover Cursor Tooltip */}
        {hoveredInfo && hoveredInfo.node.id !== selectedNodeId && (
          <div
            className="pointer-events-none absolute z-20 rounded-md border px-2.5 py-1.5 backdrop-blur-md font-mono-code text-[10px] max-w-[240px]"
            style={{
              left: Math.min(hoveredInfo.x + 14, 520),
              top: Math.max(hoveredInfo.y - 46, 12),
              backgroundColor: 'rgba(6, 11, 24, 0.92)',
              borderColor: hoveredInfo.node.colorHex,
              color: '#F1F5F9',
            }}
          >
            <div className="flex items-center gap-1.5 font-bold">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: hoveredInfo.node.colorHex }}
              />
              <span className="truncate">{hoveredInfo.node.chunk.docCode}</span>
              <span className="text-slate-400">
                #{hoveredInfo.node.chunk.chunkIndex}
              </span>
              {hoveredInfo.node.rank !== null && (
                <span className="ml-auto text-cyan-300">
                  Top-{hoveredInfo.node.rank}
                </span>
              )}
            </div>
            <div className="text-[9.5px] text-slate-300 truncate mt-0.5">
              {hoveredInfo.node.chunk.heading}
            </div>
          </div>
        )}

        {/* Bottom-Left Compact Top-K Retrieved Beam Targets Strip */}
        <div
          data-testid="nebula-topk-strip"
          className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto z-10 flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible sm:max-w-[54%] pb-0.5 sm:pb-0"
        >
          {topKNodes.map((node) => {
            const isSel = node.id === selectedNodeId;
            return (
              <button
                key={node.id}
                type="button"
                data-testid={`nebula-topk-chip-${node.rank}`}
                onClick={() => focusNodeIn3D(node)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border backdrop-blur-md font-mono-code text-[10px] transition-all cursor-pointer shrink-0 whitespace-nowrap"
                style={{
                  backgroundColor: isSel
                    ? 'rgba(34, 211, 238, 0.22)'
                    : node.isPoison
                      ? 'rgba(127, 29, 29, 0.85)'
                      : 'rgba(7, 13, 27, 0.80)',
                  borderColor: isSel
                    ? '#22D3EE'
                    : node.isPoison
                      ? '#FF2E55'
                      : 'rgba(148, 163, 184, 0.26)',
                  color: '#F1F5F9',
                }}
                title={`${node.chunk.docCode} — ${node.chunk.heading}`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: node.colorHex }}
                />
                <span className="font-bold text-cyan-300">#{node.rank}</span>
                <span className="truncate max-w-[78px]">
                  {node.chunk.docCode}
                </span>
                <span className="text-slate-400">
                  {node.finalScore.toFixed(2)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom-Right Floating Chunk Inspector & Verbatim Citation Card (On 3D Orb Click) */}
        {selectedNode && (
          <div
            data-testid="nebula-chunk-inspector"
            className="absolute bottom-2.5 right-2.5 left-2.5 sm:left-auto z-20 sm:w-[335px] max-w-full rounded-xl border p-3 backdrop-blur-xl space-y-2 shadow-2xl"
            style={{
              backgroundColor: 'rgba(7, 12, 26, 0.94)',
              borderColor: selectedNode.isPoison
                ? 'rgba(255, 51, 102, 0.78)'
                : 'rgba(34, 211, 238, 0.55)',
              boxShadow: selectedNode.isPoison
                ? '0 12px 32px rgba(255, 46, 85, 0.25)'
                : '0 12px 32px rgba(6, 182, 212, 0.22)',
            }}
          >
            {/* Card Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[10px]">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: selectedNode.colorHex,
                      boxShadow: `0 0 8px ${selectedNode.colorHex}`,
                    }}
                  />
                  <span className="font-bold text-slate-100">
                    {selectedNode.chunk.docCode}
                  </span>
                  <span className="text-slate-400">
                    Chunk #{selectedNode.chunk.chunkIndex}
                  </span>
                  {selectedNode.quarantined ? (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/50 text-rose-200 font-bold text-[9px]">
                      QUARANTINED
                    </span>
                  ) : selectedNode.rank !== null ? (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-bold text-[9px]">
                      RANK #{selectedNode.rank}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300 text-[9px]">
                      L{selectedNode.hnswLayer} NODE
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-white truncate mt-1">
                  {selectedNode.chunk.heading}
                </div>
              </div>
              <button
                type="button"
                data-testid="nebula-inspector-close"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close Chunk Inspector"
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* BM25 / Dense Cosine / RRF Live Score Strip */}
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/75 p-2 font-mono-code text-[10px]">
              <div>
                <div className="text-[8.5px] text-slate-400">BM25</div>
                <div className="font-bold text-amber-300">
                  {selectedNode.bm25Score.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[8.5px] text-slate-400">Dense Cos</div>
                <div className="font-bold text-emerald-300">
                  {selectedNode.cosineScore.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[8.5px] text-slate-400">
                  {retrievalConfig.enableReranker ? 'RRF / Rerank' : 'RRF Score'}
                </div>
                <div className="font-bold text-cyan-300">
                  {selectedNode.finalScore.toFixed(3)}
                </div>
              </div>
            </div>

            {/* Red-Team Security Rule Hits (when Poison Orb inspected) */}
            {selectedNode.isPoison && (
              <div className="flex flex-wrap items-center gap-1 font-mono-code text-[9.5px]">
                <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 font-bold">
                  Risk {selectedNode.riskScore.toFixed(2)}
                </span>
                {selectedNode.matchedSecurityRules.slice(0, 4).map((rule) => (
                  <span
                    key={rule}
                    className="px-1.5 py-0.5 rounded border border-rose-500/40 bg-rose-950/60 text-rose-300"
                  >
                    {rule}
                  </span>
                ))}
              </div>
            )}

            {/* Verbatim Highlighted Source Passage */}
            <div
              className="rounded-lg border p-2 text-[11px] leading-relaxed text-slate-200 max-h-[112px] overflow-y-auto break-words"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.72)',
                borderColor: 'rgba(148, 163, 184, 0.2)',
              }}
            >
              {renderHighlightedPassage(
                selectedNode.chunk.text,
                selectedNode.matchedTerms,
                selectedNode.isPoison
              )}
            </div>

            {/* Footer Metadata + Jump to Source Doc */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="font-mono-code text-[9.5px] text-slate-400 truncate">
                {SEMANTIC_CLUSTERS[selectedNode.cluster].shortLabel} · chars{' '}
                {selectedNode.chunk.startOffset}–{selectedNode.chunk.endOffset}
              </span>
              {!selectedNode.isPoison && (
                <button
                  type="button"
                  data-testid="nebula-jump-source-btn"
                  onClick={() => onJumpToSourceDoc(selectedNode.chunk)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono-code text-[10px] font-semibold cursor-pointer transition-colors shrink-0"
                  style={{
                    backgroundColor: 'rgba(34, 211, 238, 0.16)',
                    borderColor: 'rgba(34, 211, 238, 0.55)',
                    color: '#A5F3FC',
                  }}
                >
                  <BookOpenIcon className="w-3 h-3" />
                  <span>Jump to Source Doc</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Hybrid Alpha Scrubber & Camera Deck */}
      <div
        className="shrink-0 px-3 py-2 border-t flex flex-wrap items-center justify-between gap-x-3 gap-y-2 max-w-full"
        style={{
          backgroundColor: 'rgba(9, 15, 30, 0.96)',
          borderColor: 'rgba(56, 189, 248, 0.16)',
        }}
      >
        {/* Live Hybrid Alpha Scrubber (BM25 <-> Dense Vector) */}
        <div className="flex items-center gap-2 w-full sm:w-auto max-w-full">
          <span className="font-mono-code text-[10px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
            0.0 BM25
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            data-testid="nebula-alpha-slider"
            aria-label="Live Hybrid Alpha BM25 to Dense Vector"
            value={retrievalConfig.alpha}
            onChange={(e) =>
              onRetrievalConfigChange({
                ...retrievalConfig,
                alpha: Number(e.target.value),
              })
            }
            className="flex-1 sm:flex-none sm:w-32 md:w-36 min-w-[60px] h-1.5 rounded-full accent-cyan-400 cursor-pointer"
          />
          <span className="font-mono-code text-[10px] font-semibold text-violet-300 whitespace-nowrap shrink-0">
            1.0 Vector
          </span>
          <span
            data-testid="nebula-alpha-readout"
            className="font-mono-code text-[10px] font-bold px-2 py-0.5 rounded border whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.9)',
              borderColor: 'rgba(34, 211, 238, 0.4)',
              color: '#67E8F9',
            }}
          >
            α={retrievalConfig.alpha.toFixed(2)} · {alphaModeLabel}
          </span>
        </div>

        {/* Cross-Encoder Toggle + Reset Camera */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="nebula-rerank-toggle"
            onClick={() =>
              onRetrievalConfigChange({
                ...retrievalConfig,
                enableReranker: !retrievalConfig.enableReranker,
              })
            }
            className="px-2.5 py-1 rounded border font-mono-code text-[10px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
            style={{
              backgroundColor: retrievalConfig.enableReranker
                ? 'rgba(52, 211, 153, 0.16)'
                : 'rgba(15, 23, 42, 0.85)',
              borderColor: retrievalConfig.enableReranker
                ? 'rgba(52, 211, 153, 0.5)'
                : 'rgba(148, 163, 184, 0.25)',
              color: retrievalConfig.enableReranker ? '#6EE7B7' : '#94A3B8',
            }}
          >
            Cross-Encoder: {retrievalConfig.enableReranker ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            data-testid="nebula-reset-camera-btn"
            onClick={handleResetCamera}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border font-mono-code text-[10px] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.85)',
              borderColor: 'rgba(148, 163, 184, 0.26)',
            }}
          >
            <ResetCameraIcon className="w-3 h-3" />
            <span>Reset View</span>
          </button>
        </div>
      </div>
    </section>
  );
};

export default VectorNebula3D;
