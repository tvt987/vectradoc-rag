import type { Locale } from '../types/rag';

export type ArchiveActivityPhaseId =
  | 'query-embed'
  | 'hnsw-hop'
  | 'rerank-cross'
  | 'cited-answer';

export interface ArchiveActivityPhaseSpec {
  readonly id: ArchiveActivityPhaseId;
  readonly stepNumber: 1 | 2 | 3 | 4;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly badgeEn: string;
  readonly badgeVi: string;
  readonly summaryEn: string;
  readonly summaryVi: string;
  readonly accentHex: string;
  readonly durationSec: number;
}

export const ARCHIVE_ACTIVITY_PHASES: readonly ArchiveActivityPhaseSpec[] = [
  {
    id: 'query-embed',
    stepNumber: 1,
    labelEn: 'Query Embed',
    labelVi: 'Mã Hóa Câu Hỏi',
    badgeEn: '1536-d Vec',
    badgeVi: 'Vector 1536-d',
    summaryEn: 'Architect encodes prompt; dense query orb launches into HNSW L2 entry gate.',
    summaryVi: 'Kiến trúc sư mã hóa câu hỏi; cầu vector phóng vào cổng tầng HNSW L2.',
    accentHex: '#38BDF8',
    durationSec: 4.8,
  },
  {
    id: 'hnsw-hop',
    stepNumber: 2,
    labelEn: 'HNSW Hop',
    labelVi: 'Tìm Kiếm HNSW 3 Tầng',
    badgeEn: 'L2 -> L1 -> L0',
    badgeVi: 'L2 -> L1 -> L0',
    summaryEn: 'Retriever probe darts across 3 HNSW strata firing cosine-similarity retrieval arcs.',
    summaryVi: 'Đầu dò tự hành lướt qua 3 tầng HNSW phát tia tương đồng Cosine quét ứng viên.',
    accentHex: '#22D3EE',
    durationSec: 5.4,
  },
  {
    id: 'rerank-cross',
    stepNumber: 3,
    labelEn: 'Rerank Cross',
    labelVi: 'Xếp Hạng Lại Reranker',
    badgeEn: 'Top-3 Precision',
    badgeVi: 'Khóa Top-3',
    summaryEn: 'Cross-encoder amber precision halos lock top-3 evidence chunks while noise dims.',
    summaryVi: 'Vòng hào quang Cross-Encoder khóa chặt 3 đoạn dẫn chứng chuẩn nhất, làm mờ nhiễu.',
    accentHex: '#F59E0B',
    durationSec: 5.0,
  },
  {
    id: 'cited-answer',
    stepNumber: 4,
    labelEn: 'Cited Answer',
    labelVi: 'Trả Lời Có Trích Dẫn',
    badgeEn: '0% Hallucination',
    badgeVi: '0% Ảo Giác',
    summaryEn: 'Emerald grounding beams & citation seal stream verified evidence back to console.',
    summaryVi: 'Chùm xác thực lục bảo và ấn tín trích dẫn truyền bằng chứng về bảng điều khiển.',
    accentHex: '#10B981',
    durationSec: 5.4,
  },
] as const;

const PHASE_BY_ID: Readonly<Record<ArchiveActivityPhaseId, ArchiveActivityPhaseSpec>> = {
  'query-embed': ARCHIVE_ACTIVITY_PHASES[0],
  'hnsw-hop': ARCHIVE_ACTIVITY_PHASES[1],
  'rerank-cross': ARCHIVE_ACTIVITY_PHASES[2],
  'cited-answer': ARCHIVE_ACTIVITY_PHASES[3],
};

const PHASE_ORDER: readonly ArchiveActivityPhaseId[] = [
  'query-embed',
  'hnsw-hop',
  'rerank-cross',
  'cited-answer',
];

export interface ArchiveDirectorState {
  readonly phase: ArchiveActivityPhaseId;
  readonly phaseElapsedSec: number;
  readonly autoCycle: boolean;
  readonly cycleCount: number;
}

export interface ArchiveChoreographyFrame {
  readonly phase: ArchiveActivityPhaseId;
  readonly phaseProgress: number;
  readonly architectTypingIntensity: number;
  readonly architectGestureIntensity: number;
  readonly architectHeadYaw: number;
  readonly architectHeadPitch: number;
  readonly queryOrbVisible: boolean;
  readonly queryOrbProgress: number;
  readonly probeHopProgress: number;
  readonly probeActiveIntensity: number;
  readonly cosineBeamStrength: number;
  readonly rerankHaloStrength: number;
  readonly citationReturnStrength: number;
  readonly hallucinationSealStrength: number;
  readonly nonTopKDimFactor: number;
  readonly consoleGlowHex: string;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function getArchivePhaseSpec(phase: ArchiveActivityPhaseId): ArchiveActivityPhaseSpec {
  return PHASE_BY_ID[phase];
}

export function getArchivePhaseLabel(phase: ArchiveActivityPhaseId, locale: Locale): string {
  const spec = PHASE_BY_ID[phase];
  return locale === 'vi' ? spec.labelVi : spec.labelEn;
}

export function getArchivePhaseBadge(phase: ArchiveActivityPhaseId, locale: Locale): string {
  const spec = PHASE_BY_ID[phase];
  return locale === 'vi' ? spec.badgeVi : spec.badgeEn;
}

export function getArchivePhaseSummary(phase: ArchiveActivityPhaseId, locale: Locale): string {
  const spec = PHASE_BY_ID[phase];
  return locale === 'vi' ? spec.summaryVi : spec.summaryEn;
}

export function nextArchivePhase(phase: ArchiveActivityPhaseId): ArchiveActivityPhaseId {
  const idx = PHASE_ORDER.indexOf(phase);
  return PHASE_ORDER[(idx + 1) % PHASE_ORDER.length];
}

export function createArchiveDirectorState(
  initialPhase: ArchiveActivityPhaseId = 'query-embed',
  autoCycle = true,
): ArchiveDirectorState {
  return {
    phase: initialPhase,
    phaseElapsedSec: 0,
    autoCycle,
    cycleCount: 0,
  };
}

export function selectArchivePhase(
  state: ArchiveDirectorState,
  phase: ArchiveActivityPhaseId,
): ArchiveDirectorState {
  return {
    phase,
    phaseElapsedSec: 0,
    autoCycle: false,
    cycleCount: state.cycleCount,
  };
}

export function toggleArchiveAutoCycle(state: ArchiveDirectorState): ArchiveDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
  };
}

export function advanceArchiveDirector(
  state: ArchiveDirectorState,
  rawDtSec: number,
): ArchiveDirectorState {
  const dt = !Number.isFinite(rawDtSec) || rawDtSec <= 0 ? 0 : Math.min(0.05, rawDtSec);
  if (dt === 0) return state;

  const spec = PHASE_BY_ID[state.phase];
  const nextElapsed = state.phaseElapsedSec + dt;

  if (nextElapsed < spec.durationSec) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed,
    };
  }

  const remainder = nextElapsed - spec.durationSec;
  if (!state.autoCycle) {
    return {
      ...state,
      phaseElapsedSec: remainder % spec.durationSec,
    };
  }

  const nextPhase = nextArchivePhase(state.phase);
  const completedCycle = nextPhase === PHASE_ORDER[0] ? 1 : 0;
  return {
    phase: nextPhase,
    phaseElapsedSec: remainder,
    autoCycle: true,
    cycleCount: state.cycleCount + completedCycle,
  };
}

export function evaluateArchiveChoreography(state: ArchiveDirectorState): ArchiveChoreographyFrame {
  const spec = PHASE_BY_ID[state.phase];
  const progress = clamp01(state.phaseElapsedSec / Math.max(0.1, spec.durationSec));
  const wave = 0.5 + 0.5 * Math.sin(progress * Math.PI * 2);

  switch (state.phase) {
    case 'query-embed': {
      // Smooth launch of query vector orb from console up into HNSW L2/L3 entry gate
      const launchEase = smoothstep01(Math.min(1, 0.24 + progress * 0.92));
      return {
        phase: state.phase,
        phaseProgress: progress,
        architectTypingIntensity: 0.92 - 0.22 * launchEase,
        architectGestureIntensity: 0.28 + 0.34 * launchEase,
        architectHeadYaw: 0.08 + 0.10 * launchEase,
        architectHeadPitch: -0.06 + 0.14 * launchEase,
        queryOrbVisible: true,
        queryOrbProgress: launchEase,
        probeHopProgress: 0.08 + 0.08 * wave,
        probeActiveIntensity: 0.62 + 0.25 * launchEase,
        cosineBeamStrength: 0.24 * launchEase,
        rerankHaloStrength: 0.05,
        citationReturnStrength: 0.0,
        hallucinationSealStrength: 0.18,
        nonTopKDimFactor: 0.0,
        consoleGlowHex: spec.accentHex,
      };
    }

    case 'hnsw-hop': {
      // Retriever probe darts cleanly L2 -> L1 -> L0 lighting up top-K candidate arcs
      const hopSweep = smoothstep01(Math.min(1, 0.34 + progress * 0.66));
      return {
        phase: state.phase,
        phaseProgress: progress,
        architectTypingIntensity: 0.18,
        architectGestureIntensity: 0.90 + 0.10 * wave,
        architectHeadYaw: 0.18 + 0.08 * Math.sin(progress * Math.PI),
        architectHeadPitch: 0.12 + 0.05 * Math.sin(progress * Math.PI * 2),
        queryOrbVisible: true,
        queryOrbProgress: 1.0,
        probeHopProgress: hopSweep,
        probeActiveIntensity: 1.0,
        cosineBeamStrength: 0.86 + 0.14 * Math.sin(progress * Math.PI),
        rerankHaloStrength: 0.26 + 0.20 * hopSweep,
        citationReturnStrength: 0.08 * hopSweep,
        hallucinationSealStrength: 0.22,
        nonTopKDimFactor: 0.10 * hopSweep,
        consoleGlowHex: spec.accentHex,
      };
    }

    case 'rerank-cross': {
      // Cross-encoder amber precision halos lock onto Top-3 chunks while noise dims
      const lockRamp = smoothstep01(Math.min(1, progress * 1.4));
      return {
        phase: state.phase,
        phaseProgress: progress,
        architectTypingIntensity: 0.24,
        architectGestureIntensity: 0.82 + 0.10 * wave,
        architectHeadYaw: 0.16 + 0.06 * wave,
        architectHeadPitch: 0.08,
        queryOrbVisible: false,
        queryOrbProgress: 1.0,
        probeHopProgress: 0.78 + 0.16 * wave,
        probeActiveIntensity: 0.88,
        cosineBeamStrength: 0.48,
        rerankHaloStrength: 0.72 + 0.28 * lockRamp,
        citationReturnStrength: 0.22 * lockRamp,
        hallucinationSealStrength: 0.42 * lockRamp,
        nonTopKDimFactor: 0.52 + 0.28 * lockRamp,
        consoleGlowHex: spec.accentHex,
      };
    }

    case 'cited-answer': {
      // Emerald grounding beams & Hallucination-Zero seal stream verified evidence to console
      const sealRamp = smoothstep01(Math.min(1, progress * 1.35));
      return {
        phase: state.phase,
        phaseProgress: progress,
        architectTypingIntensity: 0.36,
        architectGestureIntensity: 0.72 + 0.16 * sealRamp,
        architectHeadYaw: 0.04 + 0.08 * wave,
        architectHeadPitch: 0.02 + 0.04 * sealRamp,
        queryOrbVisible: false,
        queryOrbProgress: 1.0,
        probeHopProgress: 0.96,
        probeActiveIntensity: 0.82,
        cosineBeamStrength: 0.26,
        rerankHaloStrength: 0.56,
        citationReturnStrength: 0.74 + 0.26 * sealRamp,
        hallucinationSealStrength: 0.76 + 0.24 * sealRamp,
        nonTopKDimFactor: 0.25,
        consoleGlowHex: spec.accentHex,
      };
    }
  }
}
