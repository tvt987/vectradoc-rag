import type { Locale } from '../types/rag';
import type { ArchiveActivityPhaseId } from './archiveActivityDirector';

export type ObservatoryTourStopId =
  | 'hnsw-layers'
  | 'chief-architect'
  | 'citation-prism'
  | 'rerank-hub';

export type Vec3Tuple = readonly [number, number, number];

export interface ObservatoryTourStop {
  readonly id: ObservatoryTourStopId;
  readonly index: 0 | 1 | 2 | 3;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly shortEn: string;
  readonly shortVi: string;
  readonly captionEn: string;
  readonly captionVi: string;
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
  readonly driftAmplitude: Vec3Tuple;
  readonly linkedPhase: ArchiveActivityPhaseId;
  readonly durationSec: number;
  readonly glideFraction: number;
}

/**
 * 4-Landmark Guided Cinematic Camera Tour across the VectraDoc AI 3D Observatory:
 * 1. HNSW Vector Layers -> 2. Chief AI Retrieval Architect -> 3. Semantic Citation Prism -> 4. Cross-Encoder Rerank Hub
 * All camera positions stay strictly in the unobstructed front hemisphere (z > 6.5) with zero wall clipping.
 */
export const OBSERVATORY_TOUR_STOPS: readonly ObservatoryTourStop[] = [
  {
    id: 'hnsw-layers',
    index: 0,
    labelEn: 'HNSW Vector Layers',
    labelVi: 'Tầng Vector HNSW',
    shortEn: 'HNSW Layers',
    shortVi: 'Tầng HNSW',
    captionEn: 'L0–L3 engraved strata & multi-hop cosine retrieval descent',
    captionVi: '4 tầng kính HNSW L0–L3 & quỹ đạo bước nhảy Cosine',
    position: [3.85, 3.45, 10.65],
    target: [0.0, 0.2, 0.0],
    driftAmplitude: [0.55, 0.14, 0.22],
    linkedPhase: 'hnsw-hop',
    durationSec: 5.4,
    glideFraction: 0.36,
  },
  {
    id: 'chief-architect',
    index: 1,
    labelEn: 'Chief AI Retrieval Architect',
    labelVi: 'Kiến Trúc Sư Truy Xuất AI',
    shortEn: 'AI Architect',
    shortVi: 'Kiến Trúc Sư',
    captionEn: 'Operator terrace, live 1536-d query console & citation slate',
    captionVi: 'Bệ điều hành, bảng truy vấn 1536-d & thẻ dẫn chứng',
    position: [-0.85, 0.38, 8.55],
    target: [-3.15, -0.76, 3.32],
    driftAmplitude: [0.38, 0.09, 0.18],
    linkedPhase: 'query-embed',
    durationSec: 5.4,
    glideFraction: 0.38,
  },
  {
    id: 'citation-prism',
    index: 2,
    labelEn: 'Semantic Citation Prism',
    labelVi: 'Lăng Kính Trích Dẫn',
    shortEn: 'Citation Prism',
    shortVi: 'Lăng Kính L3',
    captionEn: 'L3 query astrolabe beacon & emerald provenance filaments',
    captionVi: 'Lăng kính truy vấn L3 & sợi xác thực nguồn lục bảo',
    position: [-3.1, 3.6, 7.15],
    target: [0.0, 1.52, 0.15],
    driftAmplitude: [0.48, 0.12, 0.2],
    linkedPhase: 'cited-answer',
    durationSec: 5.4,
    glideFraction: 0.38,
  },
  {
    id: 'rerank-hub',
    index: 3,
    labelEn: 'Cross-Encoder Rerank Hub',
    labelVi: 'Trạm Xếp Hạng Reranker',
    shortEn: 'Rerank Hub',
    shortVi: 'Trạm Rerank',
    captionEn: 'Amber precision halos elevating Top-3 verified evidence chunks',
    captionVi: 'Vòng hào quang hổ phách nâng hạng Top-3 đoạn dẫn chứng',
    position: [2.55, 1.88, 7.55],
    target: [-0.25, 0.12, 0.25],
    driftAmplitude: [0.46, 0.1, 0.2],
    linkedPhase: 'rerank-cross',
    durationSec: 5.4,
    glideFraction: 0.36,
  },
] as const;

export interface ObservatoryTourState {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopElapsedSec: number;
  readonly completedLoops: number;
}

export interface ObservatoryTourPose {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopId: ObservatoryTourStopId;
  readonly linkedPhase: ArchiveActivityPhaseId;
  readonly progress: number;
  readonly isGliding: boolean;
  readonly position: Vec3Tuple;
  readonly target: Vec3Tuple;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/** C2-continuous Ken Perlin smootherstep for zero-jerk cinematic glides */
export function smootherstep01(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function normalizeStopIndex(index: number): number {
  const n = OBSERVATORY_TOUR_STOPS.length;
  return ((Math.trunc(index) % n) + n) % n;
}

function computeDwellPosition(stop: ObservatoryTourStop, dwellT: number): Vec3Tuple {
  const theta = clamp01(dwellT) * Math.PI;
  const dx = Math.sin(theta) * stop.driftAmplitude[0];
  const dy = Math.sin(theta * 2) * stop.driftAmplitude[1] * 0.5;
  const dz = (1 - Math.cos(theta)) * 0.5 * stop.driftAmplitude[2];
  return [
    stop.position[0] + dx,
    stop.position[1] + dy,
    stop.position[2] + dz,
  ];
}

export function createObservatoryTourState(
  active = false,
  stopIndex = 0,
): ObservatoryTourState {
  return {
    active,
    stopIndex: normalizeStopIndex(stopIndex),
    stopElapsedSec: 0,
    completedLoops: 0,
  };
}

export function startObservatoryTour(
  state: ObservatoryTourState,
  stopIndex = 0,
): ObservatoryTourState {
  return {
    active: true,
    stopIndex: normalizeStopIndex(stopIndex),
    stopElapsedSec: 0,
    completedLoops: state.completedLoops,
  };
}

export function stopObservatoryTour(
  state: ObservatoryTourState,
): ObservatoryTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export function toggleObservatoryTour(
  state: ObservatoryTourState,
): ObservatoryTourState {
  return state.active ? stopObservatoryTour(state) : startObservatoryTour(state, 0);
}

export function advanceObservatoryTour(
  state: ObservatoryTourState,
  rawDtSec: number,
): ObservatoryTourState {
  if (!state.active) return state;
  const dt = !Number.isFinite(rawDtSec) || rawDtSec <= 0 ? 0 : Math.min(0.05, rawDtSec);
  if (dt === 0) return state;

  const stop = OBSERVATORY_TOUR_STOPS[normalizeStopIndex(state.stopIndex)];
  const nextElapsed = state.stopElapsedSec + dt;
  if (nextElapsed < stop.durationSec) {
    return {
      ...state,
      stopElapsedSec: nextElapsed,
    };
  }

  const nextIndex = normalizeStopIndex(state.stopIndex + 1);
  const completedLoop = nextIndex === 0 ? 1 : 0;
  return {
    active: true,
    stopIndex: nextIndex,
    stopElapsedSec: nextElapsed - stop.durationSec,
    completedLoops: state.completedLoops + completedLoop,
  };
}

export function evaluateObservatoryTourPose(
  state: ObservatoryTourState,
): ObservatoryTourPose {
  const idx = normalizeStopIndex(state.stopIndex);
  const stop = OBSERVATORY_TOUR_STOPS[idx];
  const prevStop = OBSERVATORY_TOUR_STOPS[normalizeStopIndex(idx - 1)];
  const progress = clamp01(state.stopElapsedSec / Math.max(0.1, stop.durationSec));
  const glideFrac = stop.glideFraction;

  if (progress < glideFrac) {
    const glideT = smootherstep01(progress / Math.max(0.05, glideFrac));
    const fromPos = computeDwellPosition(prevStop, 1.0);
    const toPos = computeDwellPosition(stop, 0.0);
    // Gentle outward/upward scenic arc during cross-stop flight so camera never clips pillars
    const arcLift = Math.sin(glideT * Math.PI) * 0.42;
    const arcPushZ = Math.sin(glideT * Math.PI) * 0.55;

    return {
      active: state.active,
      stopIndex: idx,
      stopId: stop.id,
      linkedPhase: stop.linkedPhase,
      progress,
      isGliding: true,
      position: [
        fromPos[0] + (toPos[0] - fromPos[0]) * glideT,
        fromPos[1] + (toPos[1] - fromPos[1]) * glideT + arcLift,
        fromPos[2] + (toPos[2] - fromPos[2]) * glideT + arcPushZ,
      ],
      target: [
        prevStop.target[0] + (stop.target[0] - prevStop.target[0]) * glideT,
        prevStop.target[1] + (stop.target[1] - prevStop.target[1]) * glideT,
        prevStop.target[2] + (stop.target[2] - prevStop.target[2]) * glideT,
      ],
    };
  }

  const dwellT = (progress - glideFrac) / Math.max(0.05, 1 - glideFrac);
  return {
    active: state.active,
    stopIndex: idx,
    stopId: stop.id,
    linkedPhase: stop.linkedPhase,
    progress,
    isGliding: false,
    position: computeDwellPosition(stop, dwellT),
    target: stop.target,
  };
}

export function getTourStopLabel(
  stopIndex: number,
  locale: Locale,
): string {
  const stop = OBSERVATORY_TOUR_STOPS[normalizeStopIndex(stopIndex)];
  return locale === 'vi' ? stop.labelVi : stop.labelEn;
}

export function getTourStopShortLabel(
  stopIndex: number,
  locale: Locale,
): string {
  const stop = OBSERVATORY_TOUR_STOPS[normalizeStopIndex(stopIndex)];
  return locale === 'vi' ? stop.shortVi : stop.shortEn;
}

export function getTourStopCaption(
  stopIndex: number,
  locale: Locale,
): string {
  const stop = OBSERVATORY_TOUR_STOPS[normalizeStopIndex(stopIndex)];
  return locale === 'vi' ? stop.captionVi : stop.captionEn;
}
