import { describe, expect, it } from 'vitest';
import viteConfigRaw from '../../../vite.config.ts?raw';
import appSrcRaw from '../../App.tsx?raw';
import stageSrcRaw from '../../components/HnswObservatoryStage.tsx?raw';
import { detectRenderTier } from '../../graphics/studioStageRuntime';
import runtimeSrcRaw from '../../graphics/studioStageRuntime.ts?raw';
import cssSrcRaw from '../../index.css?raw';
import sceneSrcRaw from '../../scene/buildArchiveObservatory.ts?raw';
import {
  OBSERVATORY_TOUR_STOPS,
  advanceObservatoryTour,
  createObservatoryTourState,
  evaluateObservatoryTourPose,
  getTourStopCaption,
  getTourStopLabel,
  getTourStopShortLabel,
  smootherstep01,
  startObservatoryTour,
  stopObservatoryTour,
  toggleObservatoryTour,
} from '../observatoryTourDirector';
import {
  createRagAudioFoley,
  type AudioContextLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike,
} from '../ragAudioFoley';

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function createMockParam(initial = 0): AudioParamLike {
  return {
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    },
    cancelScheduledValues() {
      // no-op
    },
  };
}

interface MockAudioTelemetry {
  oscillatorsCreated: number;
  startedFrequencies: number[];
  resumeCalls: number;
  suspendCalls: number;
  closeCalls: number;
  state: AudioContextState;
}

function createMockAudioContext(): {
  ctx: AudioContextLike;
  telemetry: MockAudioTelemetry;
} {
  const telemetry: MockAudioTelemetry = {
    oscillatorsCreated: 0,
    startedFrequencies: [],
    resumeCalls: 0,
    suspendCalls: 0,
    closeCalls: 0,
    state: 'running',
  };

  const ctx: AudioContextLike = {
    get state() {
      return telemetry.state;
    },
    currentTime: 1.0,
    destination: {
      connect: () => undefined,
      disconnect: () => undefined,
    },
    createOscillator: (): OscillatorNodeLike => {
      telemetry.oscillatorsCreated += 1;
      const freq = createMockParam(440);
      return {
        type: 'sine',
        frequency: freq,
        onended: null,
        connect: () => undefined,
        disconnect: () => undefined,
        start: () => {
          telemetry.startedFrequencies.push(freq.value);
        },
        stop: () => undefined,
      };
    },
    createGain: (): GainNodeLike => ({
      gain: createMockParam(1),
      connect: () => undefined,
      disconnect: () => undefined,
    }),
    createBiquadFilter: (): BiquadFilterNodeLike => ({
      type: 'lowpass',
      frequency: createMockParam(3400),
      Q: createMockParam(1),
      connect: () => undefined,
      disconnect: () => undefined,
    }),
    resume: async () => {
      telemetry.resumeCalls += 1;
      telemetry.state = 'running';
    },
    suspend: async () => {
      telemetry.suspendCalls += 1;
      telemetry.state = 'suspended';
    },
    close: async () => {
      telemetry.closeCalls += 1;
      telemetry.state = 'closed';
    },
  };

  return { ctx, telemetry };
}

describe('Wave 19A+C T=0 Lean Bundle & Preload Hygiene', () => {
  it('excludes Three.js, Observatory 3D, Workbench, and Project Docs from T=0 modulePreload', () => {
    expect(viteConfigRaw).toContain('modulePreload');
    expect(viteConfigRaw).toContain('resolveDependencies');
    expect(viteConfigRaw).toContain('three-');
    expect(viteConfigRaw).toContain('observatory-3d');
    expect(viteConfigRaw).toContain('workbench-');
    expect(viteConfigRaw).toContain('project-docs');
    // Three.js is split across three-core and three-renderer (< 500 KB each)
    expect(viteConfigRaw).toContain('three-core');
    expect(viteConfigRaw).toContain('three-renderer');
  });

  it('keeps App.tsx deferred with React.lazy, useDeferredValue, startTransition, and on-demand ProjectDocsDrawer', () => {
    expect(appSrcRaw).toContain("lazy(() => import('./components/HnswObservatoryStage'))");
    expect(appSrcRaw).toContain("lazy(() => import('./components/DeepWorkbench'))");
    expect(appSrcRaw).toContain("import('./components/ProjectDocsDrawer')");
    expect(appSrcRaw).toContain('lazy(preloadProjectDocsDrawer)');
    expect(appSrcRaw).toContain('useDeferredValue');
    expect(appSrcRaw).toContain('startTransition');
    expect(appSrcRaw).toContain('data-testid="project-docs-launcher"');
  });

  it('downscales 2048 shadow maps and uses BasicShadowMap + 512px on SwiftShader with zero backdrop-filter', () => {
    const swProfile = detectRenderTier(null);
    expect(swProfile.tier).toBe('balanced-swiftshader');
    expect(swProfile.shadowMapSize).toBe(512);
    expect(swProfile.shadowAutoUpdate).toBe(false);

    const fakeGpuGl = {
      RENDERER: 0x1f01,
      VENDOR: 0x1f00,
      getExtension: () => null,
      getParameter: (param: number) => (param === 0x1f01 ? 'NVIDIA RTX 4070' : 'NVIDIA'),
    } as unknown as WebGL2RenderingContext;
    const gpuProfile = detectRenderTier(fakeGpuGl);
    expect(gpuProfile.tier).toBe('high-gpu');
    expect(gpuProfile.shadowMapSize).toBe(1024);
    expect(gpuProfile.shadowMapSize).toBeLessThan(2048);

    expect(runtimeSrcRaw).not.toContain('2048');
    expect(sceneSrcRaw).not.toContain('2048');
    expect(runtimeSrcRaw).toContain('THREE.BasicShadowMap');
    expect(sceneSrcRaw).toContain('THREE.BasicShadowMap');
    expect(sceneSrcRaw).toContain('512');
    expect(cssSrcRaw).not.toMatch(/backdrop-filter\s*:/i);
    expect(stageSrcRaw).not.toMatch(/backdrop-filter\s*:/i);
    expect(EMOJI_OR_DINGBAT_RE.test(stageSrcRaw)).toBe(false);
  });
});

describe('Wave 19C Guided Cinematic Camera Tour Kinematics', () => {
  it('defines all 4 bilingual landmarks in unobstructed front-hemisphere coordinates with zero emojis', () => {
    expect(OBSERVATORY_TOUR_STOPS).toHaveLength(4);
    expect(OBSERVATORY_TOUR_STOPS.map((s) => s.id)).toEqual([
      'hnsw-layers',
      'chief-architect',
      'citation-prism',
      'rerank-hub',
    ]);

    OBSERVATORY_TOUR_STOPS.forEach((stop, idx) => {
      expect(stop.index).toBe(idx);
      expect(stop.position[2]).toBeGreaterThan(6.5);
      expect(stop.durationSec).toBeGreaterThan(3);
      expect(stop.glideFraction).toBeGreaterThan(0.15);
      expect(stop.glideFraction).toBeLessThan(0.6);

      const enLabel = getTourStopLabel(idx, 'en');
      const viLabel = getTourStopLabel(idx, 'vi');
      const enShort = getTourStopShortLabel(idx, 'en');
      const viShort = getTourStopShortLabel(idx, 'vi');
      const enCap = getTourStopCaption(idx, 'en');
      const viCap = getTourStopCaption(idx, 'vi');

      for (const txt of [enLabel, viLabel, enShort, viShort, enCap, viCap]) {
        expect(txt.length).toBeGreaterThan(3);
        expect(EMOJI_OR_DINGBAT_RE.test(txt)).toBe(false);
      }
    });
  });

  it('maintains C2 smootherstep boundaries, monotonic glide progression, and clamped dt looping', () => {
    expect(smootherstep01(-0.5)).toBe(0);
    expect(smootherstep01(0)).toBe(0);
    expect(smootherstep01(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstep01(1)).toBe(1);
    expect(smootherstep01(1.5)).toBe(1);

    let state = createObservatoryTourState(false, 0);
    expect(advanceObservatoryTour(state, 0.05)).toBe(state);

    state = toggleObservatoryTour(state);
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(0);

    // Clamps extreme/invalid delta times strictly to [0, 0.05]
    expect(advanceObservatoryTour(state, Number.NaN)).toBe(state);
    expect(advanceObservatoryTour(state, -0.5)).toBe(state);
    const clamped = advanceObservatoryTour(state, 42.0);
    expect(clamped.stopElapsedSec).toBeCloseTo(0.05, 5);

    const visitedStops: number[] = [state.stopIndex];
    const totalDuration = OBSERVATORY_TOUR_STOPS.reduce((sum, s) => sum + s.durationSec, 0);
    const steps = Math.ceil((totalDuration + 0.4) / 0.05);
    let sawGlide = false;
    let sawDwell = false;

    for (let i = 0; i < steps; i++) {
      const prevIdx = state.stopIndex;
      state = advanceObservatoryTour(state, 0.05);
      const pose = evaluateObservatoryTourPose(state);
      if (pose.isGliding) sawGlide = true;
      else sawDwell = true;
      for (const coord of [...pose.position, ...pose.target]) {
        expect(Number.isFinite(coord)).toBe(true);
      }
      if (state.stopIndex !== prevIdx) {
        visitedStops.push(state.stopIndex);
      }
    }

    expect(visitedStops).toEqual([0, 1, 2, 3, 0]);
    expect(state.completedLoops).toBe(1);
    expect(sawGlide).toBe(true);
    expect(sawDwell).toBe(true);

    const stopped = stopObservatoryTour(state);
    expect(stopped.active).toBe(false);
    const restarted = startObservatoryTour(stopped, 2);
    expect(restarted.active).toBe(true);
    expect(restarted.stopIndex).toBe(2);
    expect(restarted.stopElapsedSec).toBe(0);
  });
});

describe('Wave 19C Opt-In Procedural Web Audio Foley', () => {
  it('stays strictly muted by default and degrades safely when Web Audio is unavailable', () => {
    const fallbackFoley = createRagAudioFoley({
      createAudioContext: () => null,
    });

    const before = fallbackFoley.getSnapshot();
    expect(before.enabled).toBe(false);
    expect(before.audible).toBe(false);

    // Attempting to opt-in when AudioContext is unavailable fails gracefully without throwing
    expect(fallbackFoley.toggle()).toBe(false);
    expect(fallbackFoley.setEnabled(true)).toBe(false);
    expect(fallbackFoley.getSnapshot().supported).toBe(false);
    expect(fallbackFoley.getSnapshot().enabled).toBe(false);

    fallbackFoley.syncChoreography('hnsw-hop', 0.45);
    fallbackFoley.playNodeInspect(1, false);
    fallbackFoley.playTourTransition(1);
    expect(fallbackFoley.getSnapshot().triggerCount).toBe(0);
    fallbackFoley.dispose();
  });

  it('synthesizes crystalline HNSW hop & citation pulses on opt-in and auto-silences on pause/dispose', () => {
    let fakeClockMs = 1000;
    let createdCount = 0;
    const { ctx, telemetry } = createMockAudioContext();

    const foley = createRagAudioFoley({
      nowMs: () => fakeClockMs,
      minPulseIntervalMs: 100,
      createAudioContext: () => {
        createdCount += 1;
        return ctx;
      },
    });

    // Zero AudioContext allocation while muted!
    foley.syncChoreography('query-embed', 0.25);
    foley.playHopPulse(0);
    expect(createdCount).toBe(0);
    expect(telemetry.oscillatorsCreated).toBe(0);

    // Explicit opt-in initializes AudioContext and plays soft confirmation shimmer
    expect(foley.toggle()).toBe(true);
    expect(createdCount).toBe(1);
    expect(foley.getSnapshot().audible).toBe(true);
    expect(telemetry.oscillatorsCreated).toBeGreaterThan(0);

    const oscAfterOptIn = telemetry.oscillatorsCreated;

    // Phase change + HNSW hop pulses advance cleanly
    fakeClockMs += 200;
    foley.syncChoreography('hnsw-hop', 0.05);
    expect(telemetry.oscillatorsCreated).toBeGreaterThan(oscAfterOptIn);

    const oscAfterPhase = telemetry.oscillatorsCreated;
    fakeClockMs += 200;
    foley.syncChoreography('hnsw-hop', 0.42);
    expect(telemetry.oscillatorsCreated).toBeGreaterThan(oscAfterPhase);

    const oscAfterHop = telemetry.oscillatorsCreated;
    fakeClockMs += 200;
    foley.syncChoreography('cited-answer', 0.52);
    expect(telemetry.oscillatorsCreated).toBeGreaterThan(oscAfterHop);

    // Suspend silences output and prevents new synthesis until resumed
    foley.setSuspended(true);
    expect(foley.getSnapshot().audible).toBe(false);
    expect(telemetry.suspendCalls).toBeGreaterThanOrEqual(1);

    const oscWhileSuspended = telemetry.oscillatorsCreated;
    fakeClockMs += 250;
    foley.playCitationVerify(1);
    expect(telemetry.oscillatorsCreated).toBe(oscWhileSuspended);

    // Resume restores audio synthesis
    foley.setSuspended(false);
    expect(foley.getSnapshot().audible).toBe(true);
    expect(telemetry.resumeCalls).toBeGreaterThanOrEqual(1);

    fakeClockMs += 250;
    foley.playNodeInspect(1, false);
    foley.playNodeInspect(null, true);
    expect(telemetry.oscillatorsCreated).toBeGreaterThan(oscWhileSuspended);

    // Clean disposal closes AudioContext and marks disposed
    foley.dispose();
    expect(telemetry.closeCalls).toBe(1);
    expect(foley.getSnapshot().disposed).toBe(true);
    expect(foley.toggle()).toBe(false);
  });
});
