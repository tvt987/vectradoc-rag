import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  StudioStageRuntime,
  type RenderTier,
} from '../graphics';
import {
  CLUSTER_CRYSTAL_HEX,
  OBSERVATORY_CAMERA_PRESETS,
  buildArchiveObservatory,
  type ArchiveObservatoryController,
  type ObservatoryCameraPreset,
  type ObservatoryLightingMode,
} from '../scene/buildArchiveObservatory';
import { SEMANTIC_CLUSTERS } from '../engines/vectorNebula3DEngine';
import {
  ARCHIVE_ACTIVITY_PHASES,
  advanceArchiveDirector,
  createArchiveDirectorState,
  evaluateArchiveChoreography,
  getArchivePhaseBadge,
  getArchivePhaseLabel,
  getArchivePhaseSpec,
  getArchivePhaseSummary,
  selectArchivePhase,
  toggleArchiveAutoCycle,
  type ArchiveActivityPhaseId,
  type ArchiveDirectorState,
} from '../engines/archiveActivityDirector';
import {
  OBSERVATORY_TOUR_STOPS,
  advanceObservatoryTour,
  createObservatoryTourState,
  evaluateObservatoryTourPose,
  getTourStopCaption,
  getTourStopShortLabel,
  stopObservatoryTour,
  toggleObservatoryTour,
  type ObservatoryTourState,
} from '../engines/observatoryTourDirector';
import {
  createRagAudioFoley,
  type RagAudioFoleyEngine,
} from '../engines/ragAudioFoley';
import type {
  Locale,
  NebulaChunkNode,
  NebulaSceneSnapshot,
} from '../types/rag';

export interface HnswObservatoryStageProps {
  locale: Locale;
  snapshot: NebulaSceneSnapshot;
  lightingMode: ObservatoryLightingMode;
  onLightingModeChange: (next: ObservatoryLightingMode) => void;
  cutawayEnabled: boolean;
  onToggleCutaway: () => void;
  showHnswLayers: boolean;
  enableReranker: boolean;
  selectedNodeId: string | null;
  onSelectNode: (node: NebulaChunkNode | null) => void;
}

interface CameraFlight {
  active: boolean;
  startMs: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

export const HnswObservatoryStage: React.FC<HnswObservatoryStageProps> = ({
  locale,
  snapshot,
  lightingMode,
  onLightingModeChange,
  cutawayEnabled,
  onToggleCutaway,
  showHnswLayers,
  enableReranker,
  selectedNodeId,
  onSelectNode,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsReadoutRef = useRef<HTMLSpanElement | null>(null);

  const [cameraPreset, setCameraPreset] = useState<ObservatoryCameraPreset>('hero');
  const [paused, setPaused] = useState(false);
  const [activePhase, setActivePhase] = useState<ArchiveActivityPhaseId>('query-embed');
  const [autoCycle, setAutoCycle] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStopIndex, setTourStopIndex] = useState(0);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [webglError, setWebglError] = useState<string | null>(null);

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const directorStateRef = useRef<ArchiveDirectorState>(
    createArchiveDirectorState('query-embed', true),
  );
  const activePhaseRef = useRef<ArchiveActivityPhaseId>('query-embed');
  const tourStateRef = useRef<ObservatoryTourState>(createObservatoryTourState(false, 0));
  const tourStopIndexRef = useRef<number>(0);
  const foleyRef = useRef<RagAudioFoleyEngine | null>(null);
  const tourPosScratchRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const tourTargetScratchRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const controllerRef = useRef<ArchiveObservatoryController | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const flightRef = useRef<CameraFlight>({
    active: false,
    startMs: 0,
    durationMs: 560,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  });

  const flyToPreset = useCallback((preset: ObservatoryCameraPreset) => {
    if (tourStateRef.current.active) {
      tourStateRef.current = stopObservatoryTour(tourStateRef.current);
      setTourActive(false);
    }
    setCameraPreset(preset);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const spec = OBSERVATORY_CAMERA_PRESETS[preset];
    if (!cam || !ctrl) return;

    ctrl.autoRotate = preset === 'hero' && !pausedRef.current;
    if (runtimeRef.current?.renderTier === 'balanced-swiftshader') {
      flightRef.current.active = false;
      cam.position.set(spec.position[0], spec.position[1], spec.position[2]);
      ctrl.target.set(spec.target[0], spec.target[1], spec.target[2]);
      ctrl.update();
    } else {
      flightRef.current = {
        active: true,
        startMs: performance.now(),
        durationMs: 380,
        fromPos: cam.position.clone(),
        toPos: new THREE.Vector3(spec.position[0], spec.position[1], spec.position[2]),
        fromTarget: ctrl.target.clone(),
        toTarget: new THREE.Vector3(spec.target[0], spec.target[1], spec.target[2]),
      };
    }
    runtimeRef.current?.requestImmediateRender();
  }, []);

  const zoomCameraByFactor = useCallback((factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    flightRef.current.active = false;
    const offset = cam.position.clone().sub(ctrl.target);
    const nextLen = Math.max(4.4, Math.min(20.0, offset.length() * factor));
    offset.setLength(nextLen);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
    runtimeRef.current?.requestImmediateRender();
  }, []);

  // Keyboard shortcuts (R reset, Space pause/play)
  useEffect(() => {
    const onReset = () => flyToPreset('hero');
    const onTogglePlay = () => {
      setPaused((prev) => {
        const next = !prev;
        if (controlsRef.current) {
          controlsRef.current.autoRotate = !next;
        }
        return next;
      });
    };
    window.addEventListener('vectradoc:reset-camera', onReset);
    window.addEventListener('vectradoc:toggle-play', onTogglePlay);
    return () => {
      window.removeEventListener('vectradoc:reset-camera', onReset);
      window.removeEventListener('vectradoc:toggle-play', onTogglePlay);
    };
  }, [flyToPreset]);

  // Mount persistent WebGL2 StudioStageRuntime & Archive Observatory ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    const heroCam = OBSERVATORY_CAMERA_PRESETS.hero;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
    camera.position.set(heroCam.position[0], heroCam.position[1], heroCam.position[2]);
    cameraRef.current = camera;

    let runtime: StudioStageRuntime;
    let controller: ArchiveObservatoryController;
    const tempScene = new THREE.Scene();

    try {
      runtime = new StudioStageRuntime({
        container,
        scene: tempScene,
        camera,
        hasRaycast: true,
        swiftshaderMaxDpr: 1.0,
        swiftshaderMinFrameIntervalMs: 145,
        // Rule 9: direct DOM ref mutation (ZERO React setState inside rAF!)
        onTelemetrySample: (fpsClamped: number, cpuMs: number, tier: RenderTier) => {
          if (fpsReadoutRef.current) {
            const tag = tier === 'high-gpu' ? 'GPU' : 'SW';
            fpsReadoutRef.current.textContent = `${fpsClamped} FPS · ${cpuMs.toFixed(1)}ms | ${tag}`;
          }
        },
      });
      controller = buildArchiveObservatory(runtime.renderer, runtime.registry, runtime.renderTier);
      // Swap runtime scene reference cleanly
      (runtime as unknown as { scene: THREE.Scene }).scene = controller.scene;
    } catch {
      setWebglError('WebGL2 context unavailable in this browser.');
      return;
    }

    runtimeRef.current = runtime;
    controllerRef.current = controller;

    // Opt-in Procedural Web Audio Foley (strictly muted until explicit Sound toggle)
    const foley = createRagAudioFoley();
    foleyRef.current = foley;

    const canvas = runtime.renderer.domElement;
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.rotateSpeed = 0.72;
    // Rule 12 CRITICAL: Disable OrbitControls native wheel hijacking so bare wheel scrolls the page!
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minDistance = 4.4;
    controls.maxDistance = 20.0;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(heroCam.target[0], heroCam.target[1], heroCam.target[2]);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.36;
    controlsRef.current = controls;

    const onControlStart = () => {
      flightRef.current.active = false;
      controls.autoRotate = false;
      if (tourStateRef.current.active) {
        tourStateRef.current = stopObservatoryTour(tourStateRef.current);
        setTourActive(false);
      }
    };
    controls.addEventListener('start', onControlStart);

    // Rule 12: Modifier-gated wheel zoom ONLY when Ctrl/Meta/Alt is held; bare wheel scrolls page natively!
    const onModifierWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        ev.preventDefault();
        const factor = ev.deltaY > 0 ? 1.1 : 0.91;
        const offset = camera.position.clone().sub(controls.target);
        const nextLen = Math.max(4.4, Math.min(20.0, offset.length() * factor));
        offset.setLength(nextLen);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      }
    };
    canvas.addEventListener('wheel', onModifierWheel, { passive: false });

    // Direct 3D Raycast Hover & Click-to-Mutate
    const raycaster = runtime.scratch.raycaster;
    const pointerNdc = runtime.scratch.vec2A;
    let downX = 0;
    let downY = 0;
    let lastHoveredId: string | null = null;

    const pickNode = (clientX: number, clientY: number): NebulaChunkNode | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointerNdc, camera);

      const poisonHit = controller.poisonHitMesh.parent?.visible
        ? raycaster.intersectObject(controller.poisonHitMesh, false)
        : [];
      if (poisonHit.length > 0) {
        return snapshotRef.current.nodes.find((n) => n.isPoison) ?? null;
      }

      const instHits = raycaster.intersectObject(controller.hitInstancedMesh, false);
      if (instHits.length > 0 && instHits[0].instanceId !== undefined) {
        const mapped = controller.getMappedNodes();
        return mapped[instHits[0].instanceId]?.node ?? null;
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 7) return;
      const hit = pickNode(ev.clientX, ev.clientY);
      if (hit) {
        if (tourStateRef.current.active) {
          tourStateRef.current = stopObservatoryTour(tourStateRef.current);
          setTourActive(false);
        }
        foleyRef.current?.playNodeInspect(hit.rank, hit.isPoison);
        onSelectNodeRef.current(hit);
        const mapped = controller.getMappedNodes().find((m) => m.node.id === hit.id);
        if (mapped) {
          flightRef.current = {
            active: true,
            startMs: performance.now(),
            durationMs: 480,
            fromPos: camera.position.clone(),
            toPos: mapped.worldPos.clone().add(new THREE.Vector3(2.4, 1.5, 4.2)),
            fromTarget: controls.target.clone(),
            toTarget: mapped.worldPos.clone(),
          };
          controls.autoRotate = false;
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const hit = pickNode(ev.clientX, ev.clientY);
      const nextId = hit ? hit.id : null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (nextId !== lastHoveredId) {
        lastHoveredId = nextId;
        setHoveredNodeId(nextId);
      }
      if (hit) {
        const rect = canvas.getBoundingClientRect();
        setHoverCoords({ x: ev.clientX - rect.left, y: ev.clientY - rect.top });
      }
    };

    const onPointerLeave = () => {
      if (lastHoveredId !== null) {
        lastHoveredId = null;
        setHoveredNodeId(null);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);

    // Sync initial state immediately before frame 1 (DARK #4 Espresso-Obsidian default!)
    controller.syncState({
      snapshot: snapshotRef.current,
      lightingMode: 'obsidian',
      cutawayEnabled: false,
      showHnswLayers: true,
      enableReranker: true,
      selectedNodeId: null,
    });

    runtime.start((dt, elapsedSec) => {
      const tourState = tourStateRef.current;
      if (tourState.active) {
        if (!pausedRef.current) {
          const nextTour = advanceObservatoryTour(tourState, dt);
          tourStateRef.current = nextTour;
          if (nextTour.stopIndex !== tourStopIndexRef.current) {
            tourStopIndexRef.current = nextTour.stopIndex;
            setTourStopIndex(nextTour.stopIndex);
            const landmark = OBSERVATORY_TOUR_STOPS[nextTour.stopIndex];
            const syncedDir = selectArchivePhase(directorStateRef.current, landmark.linkedPhase);
            directorStateRef.current = syncedDir;
            activePhaseRef.current = landmark.linkedPhase;
            setActivePhase(landmark.linkedPhase);
            foleyRef.current?.playTourTransition(nextTour.stopIndex);
          }
        }
        const pose = evaluateObservatoryTourPose(tourStateRef.current);
        const tourPos = tourPosScratchRef.current.set(
          pose.position[0],
          pose.position[1],
          pose.position[2],
        );
        const tourTarget = tourTargetScratchRef.current.set(
          pose.target[0],
          pose.target[1],
          pose.target[2],
        );
        const blend =
          runtime.renderTier === 'balanced-swiftshader'
            ? 0.65
            : 1 - Math.exp(-8.5 * Math.max(0.016, dt));
        camera.position.lerp(tourPos, blend);
        controls.target.lerp(tourTarget, blend);
        controls.autoRotate = false;
      } else {
        const flight = flightRef.current;
        if (flight.active) {
          const tRaw = Math.min(1, (performance.now() - flight.startMs) / flight.durationMs);
          const ease = 1 - Math.pow(1 - tRaw, 3);
          camera.position.lerpVectors(flight.fromPos, flight.toPos, ease);
          controls.target.lerpVectors(flight.fromTarget, flight.toTarget, ease);
          if (tRaw >= 1) flight.active = false;
        }
      }
      if (!pausedRef.current) {
        const nextDirector = advanceArchiveDirector(directorStateRef.current, dt);
        directorStateRef.current = nextDirector;
        if (nextDirector.phase !== activePhaseRef.current) {
          activePhaseRef.current = nextDirector.phase;
          setActivePhase(nextDirector.phase);
        }
      }
      const choreography = evaluateArchiveChoreography(directorStateRef.current);
      if (!pausedRef.current) {
        foleyRef.current?.syncChoreography(choreography.phase, choreography.phaseProgress);
      }
      controls.update();
      controller.updateFrame(dt, elapsedSec, pausedRef.current, choreography);
    });

    return () => {
      canvas.removeEventListener('wheel', onModifierWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      controls.removeEventListener('start', onControlStart);
      foley.dispose();
      foleyRef.current = null;
      controls.dispose();
      controller.dispose();
      runtime.dispose();
      runtimeRef.current = null;
      controllerRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  useEffect(() => {
    foleyRef.current?.setSuspended(paused);
  }, [paused]);

  const prevCutawayRef = useRef<boolean>(cutawayEnabled);
  useEffect(() => {
    if (prevCutawayRef.current === cutawayEnabled) return;
    prevCutawayRef.current = cutawayEnabled;
    flyToPreset(cutawayEnabled ? 'cutaway' : 'hero');
  }, [cutawayEnabled, flyToPreset]);

  // Sync live state changes cleanly to the persistent 3D scene (dirty-checked shadow rebake!)
  const prevShadowKeyRef = useRef<string>('');
  useEffect(() => {
    const controller = controllerRef.current;
    const runtime = runtimeRef.current;
    if (!controller || !runtime) return;
    controller.syncState({
      snapshot,
      lightingMode,
      cutawayEnabled,
      showHnswLayers,
      enableReranker,
      selectedNodeId,
    });
    const nextShadowKey = `${lightingMode}|${cutawayEnabled}|${showHnswLayers}|${enableReranker}|${snapshot.query}|${snapshot.alpha}|${snapshot.poisonStatus.injected}`;
    if (nextShadowKey !== prevShadowKeyRef.current) {
      prevShadowKeyRef.current = nextShadowKey;
      runtime.invalidateShadows();
    }
    runtime.requestImmediateRender();
  }, [snapshot, lightingMode, cutawayEnabled, showHnswLayers, enableReranker, selectedNodeId]);

  // Dynamically derive hover callout from live snapshot (Rule 7: zero stale callout subtitles!)
  const hoveredNode = useMemo(
    () => (hoveredNodeId ? snapshot.nodes.find((n) => n.id === hoveredNodeId) ?? null : null),
    [hoveredNodeId, snapshot.nodes],
  );

  const isDark = lightingMode === 'obsidian';
  const hudBg = isDark ? 'rgba(22, 17, 14, 0.92)' : 'rgba(250, 251, 254, 0.92)';
  const hudBorder = isDark ? 'rgba(226, 179, 84, 0.30)' : 'rgba(30, 41, 59, 0.16)';
  const hudText = isDark ? '#F5EFE6' : '#0F172A';
  const hudMuted = isDark ? '#BCA995' : '#475569';
  const activeBg = isDark ? '#C85A32' : '#1E3A8A';

  const statusPillLabel = tourActive
    ? `${locale === 'vi' ? 'THAM QUAN' : 'TOUR'} ${tourStopIndex + 1}/${OBSERVATORY_TOUR_STOPS.length} · ${getTourStopShortLabel(tourStopIndex, locale).toUpperCase()}`
    : `${isDark ? (locale === 'vi' ? 'ĐÊM OBSIDIAN' : 'OBSIDIAN') : (locale === 'vi' ? 'SÁNG GALLERY' : 'DAYLIGHT')} · ${
        cutawayEnabled
          ? locale === 'vi'
            ? 'MẶT CẮT LÕI'
            : 'CUTAWAY CORE'
          : cameraPreset === 'top-manifold'
            ? 'MANIFOLD'
            : cameraPreset === 'query-dive'
              ? 'QUERY DIVE'
              : 'HNSW L0–L3'
      }`;

  const handleSelectCamera = (preset: ObservatoryCameraPreset) => {
    if (preset === 'cutaway' && !cutawayEnabled) {
      onToggleCutaway();
    } else if (preset !== 'cutaway' && cutawayEnabled) {
      onToggleCutaway();
    }
    flyToPreset(preset);
  };

  const handleSelectActivityPhase = (phase: ArchiveActivityPhaseId) => {
    if (cutawayEnabled) {
      onToggleCutaway();
    }
    if (tourStateRef.current.active) {
      tourStateRef.current = stopObservatoryTour(tourStateRef.current);
      setTourActive(false);
    }
    const next = selectArchivePhase(directorStateRef.current, phase);
    directorStateRef.current = next;
    activePhaseRef.current = phase;
    setActivePhase(phase);
    setAutoCycle(false);
    foleyRef.current?.playPhaseCue(phase);
    runtimeRef.current?.requestImmediateRender();
  };

  const handleToggleAutoCycle = () => {
    const next = toggleArchiveAutoCycle(directorStateRef.current);
    directorStateRef.current = next;
    setAutoCycle(next.autoCycle);
    runtimeRef.current?.requestImmediateRender();
  };

  const handleToggleSound = () => {
    const foley = foleyRef.current;
    if (!foley) return;
    const nextEnabled = foley.toggle();
    setSoundEnabled(nextEnabled);
  };

  const handleToggleTour = () => {
    const next = toggleObservatoryTour(tourStateRef.current);
    tourStateRef.current = next;
    setTourActive(next.active);
    if (next.active) {
      flightRef.current.active = false;
      if (cutawayEnabled) {
        onToggleCutaway();
      }
      if (pausedRef.current) {
        pausedRef.current = false;
        setPaused(false);
      }
      if (controlsRef.current) {
        controlsRef.current.autoRotate = false;
      }
      tourStopIndexRef.current = next.stopIndex;
      setTourStopIndex(next.stopIndex);
      const stop = OBSERVATORY_TOUR_STOPS[next.stopIndex];
      const nextDir = selectArchivePhase(directorStateRef.current, stop.linkedPhase);
      directorStateRef.current = nextDir;
      activePhaseRef.current = stop.linkedPhase;
      setActivePhase(stop.linkedPhase);
      setAutoCycle(false);
      if (
        runtimeRef.current?.renderTier === 'balanced-swiftshader' &&
        cameraRef.current &&
        controlsRef.current
      ) {
        const pose = evaluateObservatoryTourPose(next);
        cameraRef.current.position.set(pose.position[0], pose.position[1], pose.position[2]);
        controlsRef.current.target.set(pose.target[0], pose.target[1], pose.target[2]);
        controlsRef.current.update();
      }
      foleyRef.current?.playTourTransition(next.stopIndex);
    } else if (controlsRef.current && cameraPreset === 'hero' && !pausedRef.current) {
      controlsRef.current.autoRotate = true;
    }
    runtimeRef.current?.requestImmediateRender();
  };

  const activePhaseSpec = getArchivePhaseSpec(activePhase);

  return (
    <section
      aria-label="3D Library-Archive HNSW Observatory"
      data-testid="vector-nebula-3d-stage"
      className="relative w-full h-full min-h-[440px] lg:min-h-[580px] overflow-hidden select-none"
      style={{
        backgroundColor: isDark ? '#140F0C' : '#EAEFF6',
        color: hudText,
      }}
    >
      {/* Persistent Full-Bleed WebGL2 Canvas Host */}
      <div
        ref={mountRef}
        data-testid="nebula-canvas-host"
        className="absolute inset-0 w-full h-full"
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs font-mono-code">
          {webglError}
        </div>
      )}

      {/* Unified Top Camera, Lighting & Telemetry Bar (Zero overlap on 390px & 1440px, Zero) */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex flex-wrap items-start justify-between gap-1.5">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex items-center rounded-lg border p-0.5 text-[10.5px] sm:text-[11px] font-medium"
          style={{ backgroundColor: hudBg, borderColor: hudBorder }}
          role="group"
          aria-label="Camera views"
        >
          {(
            [
              ['hero', locale === 'vi' ? 'Sảnh 3D' : 'Archive'],
              ['query-dive', locale === 'vi' ? 'Chùm RRF' : 'Query Dive'],
              ['top-manifold', locale === 'vi' ? 'Toàn cảnh' : 'Manifold'],
              ['cutaway', locale === 'vi' ? 'Mặt cắt' : 'Cutaway'],
            ] as const
          ).map(([id, label]) => {
            const active = id === 'cutaway' ? cutawayEnabled : cameraPreset === id && !cutawayEnabled;
            return (
              <button
                key={id}
                type="button"
                data-testid={`cam-preset-${id}`}
                onClick={() => handleSelectCamera(id)}
                className="px-2 sm:px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? activeBg : 'transparent',
                  color: active ? '#FFFFFF' : hudText,
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Daylight Gallery vs Obsidian Nocturne Toggle */}
        <div
          className="inline-flex items-center rounded-lg border p-0.5 text-[11px] font-medium"
          style={{ backgroundColor: hudBg, borderColor: hudBorder }}
          role="group"
          aria-label="Lighting studio mode"
        >
          <button
            type="button"
            data-testid="lighting-daylight-btn"
            onClick={() => onLightingModeChange('daylight')}
            className="px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: !isDark ? activeBg : 'transparent',
              color: !isDark ? '#FFFFFF' : hudText,
            }}
          >
            {locale === 'vi' ? 'Sáng' : 'Light Mode'}
          </button>
          <button
            type="button"
            data-testid="lighting-obsidian-btn"
            onClick={() => onLightingModeChange('obsidian')}
            className="px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: isDark ? activeBg : 'transparent',
              color: isDark ? '#FFFFFF' : hudText,
            }}
          >
            {locale === 'vi' ? 'Tối' : 'Espresso'}
          </button>
        </div>

        {/* Opt-In Procedural Web Audio Foley (Muted by Default) & Guided Cinematic Tour */}
        <div
          className="inline-flex items-center gap-0.5 rounded-lg border p-0.5 text-[10.5px] sm:text-[11px] font-medium"
          style={{ backgroundColor: hudBg, borderColor: hudBorder }}
          role="group"
          aria-label={locale === 'vi' ? 'Âm thanh & Tham quan 3D' : 'Observatory Audio and Guided Tour'}
        >
          <button
            type="button"
            data-testid="stage-sound-toggle"
            aria-pressed={soundEnabled}
            onClick={handleToggleSound}
            title={
              locale === 'vi'
                ? 'Bật/Tắt âm thanh tổng hợp Web Audio cho bước nhảy HNSW & trích dẫn'
                : 'Toggle opt-in Web Audio harmonic pulses for HNSW hops & citation chimes'
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: soundEnabled
                ? isDark
                  ? 'rgba(16, 185, 129, 0.24)'
                  : 'rgba(6, 95, 70, 0.14)'
                : 'transparent',
              color: soundEnabled ? (isDark ? '#6EE7B7' : '#065F46') : hudText,
            }}
          >
            <svg
              className="w-3.5 h-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 6.2H5l3.2-2.7v9L5 9.8H2.5z" />
              {soundEnabled ? (
                <>
                  <path d="M10.8 5.4a3.4 3.4 0 0 1 0 5.2" />
                  <path d="M12.6 3.7a5.8 5.8 0 0 1 0 8.6" />
                </>
              ) : (
                <path d="M10.6 6l3.4 4m0-4-3.4 4" />
              )}
            </svg>
            <span>
              {locale === 'vi'
                ? soundEnabled
                  ? 'Âm: Bật'
                  : 'Âm: Tắt'
                : soundEnabled
                  ? 'Sound: ON'
                  : 'Sound: OFF'}
            </span>
          </button>

          <button
            type="button"
            data-testid="stage-tour-toggle"
            aria-pressed={tourActive}
            onClick={handleToggleTour}
            title={
              tourActive
                ? getTourStopCaption(tourStopIndex, locale)
                : locale === 'vi'
                  ? 'Bật/Tắt tham quan tự động 4 điểm nhấn của Đài Quan Sát HNSW'
                  : 'Toggle Guided Cinematic Camera Tour across 4 observatory landmarks'
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tourActive ? activeBg : 'transparent',
              color: tourActive ? '#FFFFFF' : hudText,
            }}
          >
            <svg
              className="w-3.5 h-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="5.5" />
              <path d="M6.4 9.6l1.1-3.1 3.1-1.1-1.1 3.1z" />
            </svg>
            <span>
              {locale === 'vi'
                ? tourActive
                  ? `Tour ${tourStopIndex + 1}/4`
                  : 'Tham quan'
                : tourActive
                  ? `Tour ${tourStopIndex + 1}/4`
                  : 'Tour'}
            </span>
          </button>
        </div>
      </div>

      {/* Top-Right Compact Telemetry & Firewall Status Stack (Rule 3, 7 & 14!) */}
      <div className="ml-auto flex flex-col items-end gap-1 pointer-events-none">
        <div className="flex items-center gap-1.5">
          <span
            data-testid="stage-mode-pill"
            title={tourActive ? getTourStopCaption(tourStopIndex, locale) : undefined}
            className="hidden xl:inline-flex px-2.5 py-1 rounded-md border font-mono-code text-[10px] font-semibold tracking-wide whitespace-nowrap"
            style={{ backgroundColor: hudBg, borderColor: hudBorder, color: hudText }}
          >
            {statusPillLabel}
          </span>
          <span
            data-testid="nebula-fps-pill"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono-code text-[10px] font-semibold tabular-nums whitespace-nowrap"
            style={{
              backgroundColor: isDark ? 'rgba(13, 18, 30, 0.94)' : 'rgba(15, 23, 42, 0.92)',
              borderColor: 'rgba(16, 185, 129, 0.45)',
              color: '#A7F3D0',
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span ref={fpsReadoutRef}>60 FPS · 1.8ms | SW</span>
          </span>
        </div>

        <div
          data-testid="nebula-firewall-status"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono-code text-[10px] font-bold tracking-wide whitespace-nowrap"
          style={{
            backgroundColor: snapshot.poisonStatus.breachDetected
              ? 'rgba(159, 18, 57, 0.92)'
              : snapshot.poisonStatus.quarantined
                ? 'rgba(6, 78, 59, 0.92)'
                : hudBg,
            borderColor: snapshot.poisonStatus.breachDetected
              ? '#F43F5E'
              : snapshot.poisonStatus.quarantined
                ? '#10B981'
                : hudBorder,
            color:
              snapshot.poisonStatus.breachDetected || snapshot.poisonStatus.quarantined
                ? '#FFFFFF'
                : isDark
                  ? '#6EE7B7'
                  : '#065F46',
          }}
        >
          <span>{snapshot.poisonStatus.statusBadge}</span>
          {snapshot.poisonStatus.injected && (
            <span className="px-1 py-0.5 rounded bg-black/30 text-[9px]">
              RISK {snapshot.poisonStatus.riskScore.toFixed(2)}
            </span>
          )}
        </div>
      </div>
      </div>

      {/* Hover-Only Single Precision Callout Pin (Rule 7: live synced metrics, ZERO label soup!) */}
      {hoveredNode && (
        <div
          data-testid="stage-hover-callout"
          className="pointer-events-none absolute z-20 rounded-lg border px-2.5 py-2 font-mono-code text-[10px] max-w-[248px] shadow-lg"
          style={{
            left: Math.min(Math.max(12, hoverCoords.x + 16), 720),
            top: Math.max(58, hoverCoords.y - 68),
            backgroundColor: hudBg,
            borderColor: isDark
              ? CLUSTER_CRYSTAL_HEX[hoveredNode.cluster].obsidian
              : CLUSTER_CRYSTAL_HEX[hoveredNode.cluster].daylight,
            color: hudText,
          }}
        >
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="truncate">{hoveredNode.chunk.docCode}</span>
            <span>
              {hoveredNode.quarantined
                ? 'QUARANTINED'
                : hoveredNode.rank !== null
                  ? `RANK #${hoveredNode.rank}`
                  : `L${hoveredNode.hnswLayer} NODE`}
            </span>
          </div>
          <div className="text-[10px] font-sans font-medium mt-0.5 truncate" style={{ color: hudText }}>
            {hoveredNode.chunk.heading}
          </div>
          <div className="mt-1 pt-1 border-t flex items-center justify-between gap-2 text-[9.5px]" style={{ borderColor: hudBorder, color: hudMuted }}>
            <span>BM25 {hoveredNode.bm25Score.toFixed(2)}</span>
            <span>Cos {hoveredNode.cosineScore.toFixed(2)}</span>
            <span>RRF {hoveredNode.rrfScore.toFixed(4)}</span>
          </div>
        </div>
      )}

      {/* Unified Bottom Dock: RAG Observatory Living Query Bar + Architectural Legend & Orbit Controls */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 flex flex-col gap-1.5">
        {/* Row 1: Interactive 4-Phase Living World RAG Activity Director Bar (Zero emojis, VI/EN) */}
        <div
          data-testid="living-query-director-bar"
          role="group"
          aria-label={locale === 'vi' ? 'Điều phối Truy xuất RAG Trực tiếp' : 'RAG Observatory Living Query Director'}
          title={getArchivePhaseSummary(activePhase, locale)}
          className="pointer-events-auto mx-auto max-w-full flex flex-wrap items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] sm:text-[10.5px] font-medium shadow-md"
          style={{ backgroundColor: hudBg, borderColor: hudBorder, color: hudText }}
        >
          <span
            data-testid="living-phase-badge"
            className="hidden xl:inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded font-mono-code text-[9.5px] font-semibold tracking-wide whitespace-nowrap"
            style={{ color: activePhaseSpec.accentHex }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: activePhaseSpec.accentHex }}
            />
            <span>{getArchivePhaseBadge(activePhase, locale)}</span>
          </span>

          <span
            className="hidden xl:inline-block w-px h-3.5 shrink-0"
            style={{ backgroundColor: hudBorder }}
          />

          {ARCHIVE_ACTIVITY_PHASES.map((spec) => {
            const isSelected = activePhase === spec.id;
            return (
              <button
                key={spec.id}
                type="button"
                data-testid={`activity-phase-${spec.id}`}
                aria-pressed={isSelected}
                onClick={() => handleSelectActivityPhase(spec.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: isSelected ? activeBg : 'transparent',
                  borderColor: isSelected ? spec.accentHex : 'transparent',
                  color: isSelected ? '#FFFFFF' : hudText,
                }}
              >
                <span
                  className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full font-mono-code text-[8.5px] font-bold shrink-0"
                  style={{
                    backgroundColor: isSelected
                      ? 'rgba(255, 255, 255, 0.22)'
                      : isDark
                        ? 'rgba(255, 255, 255, 0.08)'
                        : 'rgba(15, 23, 42, 0.08)',
                    color: isSelected ? '#FFFFFF' : spec.accentHex,
                  }}
                >
                  {spec.stepNumber}
                </span>
                <span>{getArchivePhaseLabel(spec.id, locale)}</span>
              </button>
            );
          })}

          <span
            className="w-px h-3.5 shrink-0"
            style={{ backgroundColor: hudBorder }}
          />

          <button
            type="button"
            data-testid="activity-auto-toggle"
            aria-pressed={autoCycle}
            onClick={handleToggleAutoCycle}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono-code text-[9.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: autoCycle
                ? isDark
                  ? 'rgba(16, 185, 129, 0.20)'
                  : 'rgba(6, 95, 70, 0.12)'
                : 'transparent',
              borderColor: autoCycle ? '#10B981' : hudBorder,
              color: autoCycle ? (isDark ? '#6EE7B7' : '#065F46') : hudMuted,
            }}
          >
            <svg
              className="w-3 h-3 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M13 6.5A5.2 5.2 0 0 0 3.7 4.6" />
              <path d="M3 2.5v2.4h2.4" />
              <path d="M3 9.5a5.2 5.2 0 0 0 9.3 1.9" />
              <path d="M13 13.5v-2.4h-2.4" />
            </svg>
            <span>{locale === 'vi' ? 'Tự động' : 'Auto'}</span>
          </button>
        </div>

        {/* Row 2: Bottom-Left Architectural Legend + Bottom-Right Orbit/Zoom Controls */}
        <div className="flex items-center justify-between gap-2">
          <div
            className="hidden md:flex items-center gap-2.5 rounded-lg border px-2.5 py-1 font-mono-code text-[10px]"
            style={{ backgroundColor: hudBg, borderColor: hudBorder, color: hudText }}
          >
            {(['architecture', 'finance', 'security', 'governance'] as const).map((cid) => {
              const swatch = isDark
                ? CLUSTER_CRYSTAL_HEX[cid].obsidian
                : CLUSTER_CRYSTAL_HEX[cid].daylight;
              return (
                <span key={cid} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: swatch }}
                  />
                  <span>{SEMANTIC_CLUSTERS[cid].shortLabel}</span>
                </span>
              );
            })}
            <span style={{ color: hudMuted }}>|</span>
            <span className="whitespace-nowrap" style={{ color: hudMuted }}>
              α={snapshot.alpha.toFixed(2)} · {enableReranker ? 'Cross-Enc' : 'RRF'}
            </span>
          </div>

          <div
            className="pointer-events-auto ml-auto inline-flex items-center gap-1 rounded-lg border p-1 font-mono-code text-[10.5px]"
            style={{ backgroundColor: hudBg, borderColor: hudBorder, color: hudText }}
          >
            <button
              type="button"
              data-testid="stage-zoom-in-btn"
              onClick={() => zoomCameraByFactor(0.84)}
              className="px-2 py-0.5 rounded border cursor-pointer font-bold"
              style={{ borderColor: hudBorder, color: hudText }}
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              data-testid="stage-zoom-out-btn"
              onClick={() => zoomCameraByFactor(1.18)}
              className="px-2 py-0.5 rounded border cursor-pointer font-bold"
              style={{ borderColor: hudBorder, color: hudText }}
              aria-label="Zoom out"
            >
              -
            </button>
            <button
              type="button"
              data-testid="stage-pause-btn"
              onClick={() => {
                setPaused((prev) => {
                  const next = !prev;
                  if (controlsRef.current) controlsRef.current.autoRotate = !next;
                  return next;
                });
              }}
              className="px-2 py-0.5 rounded border cursor-pointer"
              style={{ borderColor: hudBorder, color: hudText }}
            >
              {paused ? (locale === 'vi' ? 'Chạy' : 'Orbit') : (locale === 'vi' ? 'Dừng' : 'Pause')}
            </button>
            <button
              type="button"
              data-testid="nebula-reset-camera-btn"
              onClick={() => handleSelectCamera('hero')}
              className="px-2 py-0.5 rounded border cursor-pointer"
              style={{ borderColor: hudBorder, color: hudText }}
            >
              {locale === 'vi' ? 'Đặt lại' : 'Reset'}
            </button>
            <span className="hidden lg:inline px-1.5 text-[9.5px]" style={{ color: hudMuted }}>
              Ctrl+Scroll
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HnswObservatoryStage;
