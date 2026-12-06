import type { ArchiveActivityPhaseId } from './archiveActivityDirector';

export interface AudioParamLike {
  value: number;
  setValueAtTime: (value: number, startTime: number) => void;
  linearRampToValueAtTime: (value: number, endTime: number) => void;
  exponentialRampToValueAtTime: (value: number, endTime: number) => void;
  cancelScheduledValues?: (cancelTime: number) => void;
}

export interface AudioNodeLike {
  connect: (destination: AudioNodeLike) => unknown;
  disconnect: () => void;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  onended: (() => void) | null;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly destination: AudioNodeLike;
  createOscillator: () => OscillatorNodeLike;
  createGain: () => GainNodeLike;
  createBiquadFilter: () => BiquadFilterNodeLike;
  resume: () => Promise<void>;
  suspend: () => Promise<void>;
  close: () => Promise<void>;
}

export interface RagAudioFoleyOptions {
  readonly masterVolume?: number;
  readonly minPulseIntervalMs?: number;
  readonly createAudioContext?: () => AudioContextLike | null;
  readonly nowMs?: () => number;
}

export interface RagAudioFoleySnapshot {
  readonly supported: boolean;
  readonly enabled: boolean;
  readonly audible: boolean;
  readonly modalPaused: boolean;
  readonly documentHidden: boolean;
  readonly externalSuspended: boolean;
  readonly disposed: boolean;
  readonly triggerCount: number;
  readonly lastEvent: string | null;
}

export interface RagAudioFoleyEngine {
  readonly isSupported: () => boolean;
  readonly isEnabled: () => boolean;
  readonly setEnabled: (enabled: boolean) => boolean;
  readonly toggle: () => boolean;
  readonly setSuspended: (suspended: boolean) => void;
  readonly syncChoreography: (
    phase: ArchiveActivityPhaseId,
    phaseProgress: number,
  ) => void;
  readonly playPhaseCue: (phase: ArchiveActivityPhaseId) => void;
  readonly playHopPulse: (stepIndex: number) => void;
  readonly playCitationVerify: (citationIndex: number) => void;
  readonly playNodeInspect: (rank: number | null, isPoison: boolean) => void;
  readonly playTourTransition: (stopIndex: number) => void;
  readonly getSnapshot: () => RagAudioFoleySnapshot;
  readonly dispose: () => void;
}

// D-Lydian / Crystalline Harmonic Observatory Scale (Hz)
// Architectural, glass-resonator timbre aligned with Espresso-Obsidian & Ivory-Gold
const PHASE_ARPEGGIOS: Readonly<Record<ArchiveActivityPhaseId, readonly number[]>> = {
  'query-embed': [293.66, 440.0, 739.99],
  'hnsw-hop': [587.33, 739.99, 880.0, 1108.73],
  'rerank-cross': [369.99, 554.37, 880.0],
  'cited-answer': [293.66, 587.33, 880.0, 1174.66],
};

const HOP_PULSE_NOTES = [659.25, 880.0, 1108.73, 1318.51] as const;
const CITATION_CHIME_NOTES = [587.33, 880.0, 1174.66] as const;
const TOUR_CHIME_NOTES = [554.37, 659.25, 739.99, 880.0] as const;

const PHASE_PULSE_THRESHOLDS: Readonly<Record<ArchiveActivityPhaseId, readonly number[]>> = {
  'query-embed': [0.22, 0.64],
  'hnsw-hop': [0.14, 0.38, 0.64, 0.86],
  'rerank-cross': [0.26, 0.68],
  'cited-answer': [0.2, 0.5, 0.78],
};

interface BrowserAudioWindow {
  AudioContext?: new () => AudioContextLike;
  webkitAudioContext?: new () => AudioContextLike;
}

function getNativeAudioCtor(): (new () => AudioContextLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as BrowserAudioWindow;
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function isWebAudioSupported(): boolean {
  return getNativeAudioCtor() !== null;
}

function createNativeAudioContext(): AudioContextLike | null {
  const Ctor = getNativeAudioCtor();
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/**
 * Opt-In Procedural Web Audio Semantic Observatory Foley Engine.
 * - Muted by default (zero AudioContext created until explicit user toggle).
 * - Synthesizes crystalline harmonic arpeggio pulses synced to HNSW hop traversal
 *   and grounded citation verification with zero external audio assets.
 * - Auto-silences cleanly on `tvt:pause-bg-webgl` (e.g. Project Docs open),
 *   `document.hidden`, stage pause, or disposal.
 */
export function createRagAudioFoley(
  options: RagAudioFoleyOptions = {},
): RagAudioFoleyEngine {
  const masterVolume = Math.max(0.02, Math.min(0.3, options.masterVolume ?? 0.14));
  const minPulseIntervalMs = Math.max(40, options.minPulseIntervalMs ?? 120);
  const nowMs = options.nowMs ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const contextFactory = options.createAudioContext ?? createNativeAudioContext;

  let supported = options.createAudioContext ? true : isWebAudioSupported();
  let enabled = false;
  let modalPaused = false;
  let documentHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
  let externalSuspended = false;
  let disposed = false;

  let ctx: AudioContextLike | null = null;
  let masterGain: GainNodeLike | null = null;
  let shimmerFilter: BiquadFilterNodeLike | null = null;

  let triggerCount = 0;
  let lastEvent: string | null = null;
  let lastTriggerMs = -Infinity;
  let lastPhase: ArchiveActivityPhaseId | null = null;
  let lastBucketIdx = -1;

  const isAudibleNow = (): boolean =>
    !disposed && enabled && !modalPaused && !documentHidden && !externalSuspended;

  const syncOutputGate = (): void => {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const gainParam = masterGain.gain;

    if (isAudibleNow()) {
      try {
        gainParam.cancelScheduledValues?.(now);
        gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
        gainParam.linearRampToValueAtTime(masterVolume, now + 0.08);
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {
            // Ignore autoplay rejection until next user gesture
          });
        }
      } catch {
        // Defensive audio guard
      }
      return;
    }

    try {
      gainParam.cancelScheduledValues?.(now);
      gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
      gainParam.linearRampToValueAtTime(0.0001, now + 0.05);
      if (ctx.state === 'running') {
        void ctx.suspend().catch(() => {
          // Ignore suspension race
        });
      }
    } catch {
      // Defensive audio guard
    }
  };

  const ensureContext = (): boolean => {
    if (disposed) return false;
    if (ctx && masterGain && shimmerFilter) return true;

    const created = contextFactory();
    if (!created) {
      supported = false;
      return false;
    }

    try {
      const gain = created.createGain();
      gain.gain.setValueAtTime(0.0001, created.currentTime);

      const filter = created.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, created.currentTime);
      filter.Q.setValueAtTime(1.1, created.currentTime);

      filter.connect(gain);
      gain.connect(created.destination);

      ctx = created;
      masterGain = gain;
      shimmerFilter = filter;
      supported = true;
      return true;
    } catch {
      supported = false;
      return false;
    }
  };

  const scheduleCrystallineTone = (
    freqHz: number,
    delaySec: number,
    durationSec: number,
    peakGain: number,
    waveform: OscillatorType = 'sine',
    addOvertone = true,
  ): void => {
    if (!ctx || !shimmerFilter || !isAudibleNow()) return;
    const startAt = ctx.currentTime + Math.max(0, delaySec);
    const stopAt = startAt + Math.max(0.06, durationSec);

    try {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = waveform;
      osc.frequency.setValueAtTime(freqHz, startAt);

      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(Math.max(0.002, peakGain), startAt + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      osc.connect(env);
      env.connect(shimmerFilter);
      osc.onended = () => {
        try {
          osc.disconnect();
          env.disconnect();
        } catch {
          // Already disconnected
        }
      };
      osc.start(startAt);
      osc.stop(stopAt + 0.02);

      // Soft crystalline 2x harmonic overtone for archival glass prism shimmer
      if (addOvertone) {
        const over = ctx.createOscillator();
        const overEnv = ctx.createGain();
        over.type = 'triangle';
        over.frequency.setValueAtTime(freqHz * 2.0, startAt);

        overEnv.gain.setValueAtTime(0.0001, startAt);
        overEnv.gain.linearRampToValueAtTime(Math.max(0.001, peakGain * 0.24), startAt + 0.01);
        overEnv.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec * 0.65);

        over.connect(overEnv);
        overEnv.connect(shimmerFilter);
        over.onended = () => {
          try {
            over.disconnect();
            overEnv.disconnect();
          } catch {
            // Already disconnected
          }
        };
        over.start(startAt);
        over.stop(startAt + durationSec * 0.68 + 0.02);
      }
    } catch {
      // Defensive synthesis guard
    }
  };

  const canFirePulse = (force = false): boolean => {
    if (!isAudibleNow() || !ensureContext()) return false;
    const t = nowMs();
    if (!force && t - lastTriggerMs < minPulseIntervalMs) return false;
    lastTriggerMs = t;
    return true;
  };

  const playPhaseCue = (phase: ArchiveActivityPhaseId): void => {
    if (!canFirePulse(true)) return;
    const notes = PHASE_ARPEGGIOS[phase];
    const spacing = phase === 'hnsw-hop' ? 0.055 : 0.075;
    const dur = phase === 'cited-answer' ? 0.56 : 0.38;
    notes.forEach((freq, idx) => {
      scheduleCrystallineTone(
        freq,
        idx * spacing,
        dur,
        idx === 0 ? 0.26 : 0.2,
        phase === 'rerank-cross' ? 'triangle' : 'sine',
        true,
      );
    });
    triggerCount += 1;
    lastEvent = `phase:${phase}`;
  };

  const playHopPulse = (stepIndex: number): void => {
    if (!canFirePulse()) return;
    const idx = ((stepIndex % HOP_PULSE_NOTES.length) + HOP_PULSE_NOTES.length) % HOP_PULSE_NOTES.length;
    const freq = HOP_PULSE_NOTES[idx];
    scheduleCrystallineTone(freq, 0, 0.24, 0.22, 'sine', true);
    scheduleCrystallineTone(freq * 1.5, 0.045, 0.16, 0.1, 'triangle', false);
    triggerCount += 1;
    lastEvent = `hnsw-hop:${idx}`;
  };

  const playCitationVerify = (citationIndex: number): void => {
    if (!canFirePulse()) return;
    const idx =
      ((citationIndex % CITATION_CHIME_NOTES.length) + CITATION_CHIME_NOTES.length) %
      CITATION_CHIME_NOTES.length;
    const freq = CITATION_CHIME_NOTES[idx];
    scheduleCrystallineTone(freq, 0, 0.42, 0.22, 'sine', true);
    scheduleCrystallineTone(freq * 0.5, 0.02, 0.46, 0.12, 'sine', false);
    triggerCount += 1;
    lastEvent = `citation:${idx}`;
  };

  const playNodeInspect = (rank: number | null, isPoison: boolean): void => {
    if (!canFirePulse(true)) return;
    if (isPoison) {
      scheduleCrystallineTone(246.94, 0, 0.26, 0.22, 'triangle', false);
      scheduleCrystallineTone(185.0, 0.07, 0.28, 0.18, 'triangle', false);
      triggerCount += 1;
      lastEvent = 'inspect:poison';
      return;
    }
    const base = rank !== null && rank >= 1 ? 880.0 - Math.min(4, rank - 1) * 75 : 523.25;
    scheduleCrystallineTone(base, 0, 0.28, 0.22, 'sine', true);
    triggerCount += 1;
    lastEvent = `inspect:rank-${rank ?? 'none'}`;
  };

  const playTourTransition = (stopIndex: number): void => {
    if (!canFirePulse(true)) return;
    const idx =
      ((stopIndex % TOUR_CHIME_NOTES.length) + TOUR_CHIME_NOTES.length) % TOUR_CHIME_NOTES.length;
    const root = TOUR_CHIME_NOTES[idx];
    scheduleCrystallineTone(root, 0, 0.42, 0.18, 'sine', true);
    scheduleCrystallineTone(root * 1.25, 0.09, 0.36, 0.14, 'sine', false);
    triggerCount += 1;
    lastEvent = `tour:${idx}`;
  };

  const syncChoreography = (
    phase: ArchiveActivityPhaseId,
    phaseProgress: number,
  ): void => {
    if (!isAudibleNow()) {
      lastPhase = phase;
      return;
    }

    const clamped = phaseProgress <= 0 ? 0 : phaseProgress >= 1 ? 1 : phaseProgress;
    const thresholds = PHASE_PULSE_THRESHOLDS[phase];

    let bucketIdx = -1;
    for (let i = 0; i < thresholds.length; i++) {
      if (clamped >= thresholds[i]) {
        bucketIdx = i;
      }
    }

    if (lastPhase !== phase) {
      lastPhase = phase;
      lastBucketIdx = bucketIdx;
      playPhaseCue(phase);
      return;
    }

    // Handle loop wrap cleanly (manual phase lock wraps elapsed back to 0)
    if (bucketIdx < lastBucketIdx) {
      lastBucketIdx = bucketIdx;
      return;
    }

    if (bucketIdx > lastBucketIdx && bucketIdx >= 0) {
      lastBucketIdx = bucketIdx;
      if (phase === 'hnsw-hop') {
        playHopPulse(bucketIdx);
      } else if (phase === 'cited-answer') {
        playCitationVerify(bucketIdx);
      } else if (phase === 'query-embed') {
        playHopPulse(bucketIdx);
      } else {
        playCitationVerify(bucketIdx);
      }
    }
  };

  const handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === modalPaused) return;
    modalPaused = paused;
    syncOutputGate();
  };

  const handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    const hidden = Boolean(document.hidden);
    if (hidden === documentHidden) return;
    documentHidden = hidden;
    syncOutputGate();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('tvt:pause-bg-webgl', handleModalPause);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    isSupported: () => supported,
    isEnabled: () => enabled,
    setEnabled: (nextEnabled: boolean): boolean => {
      if (disposed) return false;
      if (!nextEnabled) {
        enabled = false;
        syncOutputGate();
        return false;
      }
      if (!ensureContext()) {
        enabled = false;
        return false;
      }
      enabled = true;
      syncOutputGate();
      // Subtle immediate confirmation harmonic shimmer on opt-in
      if (isAudibleNow()) {
        scheduleCrystallineTone(587.33, 0, 0.24, 0.16, 'sine', true);
        scheduleCrystallineTone(880.0, 0.06, 0.3, 0.14, 'sine', false);
        triggerCount += 1;
        lastEvent = 'opt-in:enabled';
      }
      return true;
    },
    toggle: (): boolean => {
      if (disposed) return false;
      if (enabled) {
        enabled = false;
        syncOutputGate();
        return false;
      }
      if (!ensureContext()) {
        enabled = false;
        return false;
      }
      enabled = true;
      syncOutputGate();
      if (isAudibleNow()) {
        scheduleCrystallineTone(587.33, 0, 0.24, 0.16, 'sine', true);
        scheduleCrystallineTone(880.0, 0.06, 0.3, 0.14, 'sine', false);
        triggerCount += 1;
        lastEvent = 'opt-in:enabled';
      }
      return true;
    },
    setSuspended: (suspended: boolean): void => {
      if (externalSuspended === suspended) return;
      externalSuspended = suspended;
      syncOutputGate();
    },
    syncChoreography,
    playPhaseCue,
    playHopPulse,
    playCitationVerify,
    playNodeInspect,
    playTourTransition,
    getSnapshot: (): RagAudioFoleySnapshot => ({
      supported,
      enabled,
      audible: isAudibleNow(),
      modalPaused,
      documentHidden,
      externalSuspended,
      disposed,
      triggerCount,
      lastEvent,
    }),
    dispose: (): void => {
      if (disposed) return;
      disposed = true;
      enabled = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', handleModalPause);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      try {
        shimmerFilter?.disconnect();
        masterGain?.disconnect();
      } catch {
        // Ignore teardown race
      }
      if (ctx) {
        void ctx.close().catch(() => {
          // Ignore close errors
        });
      }
      shimmerFilter = null;
      masterGain = null;
      ctx = null;
    },
  };
}
