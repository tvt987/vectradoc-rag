import { describe, expect, it } from 'vitest';
import {
  ARCHIVE_ACTIVITY_PHASES,
  advanceArchiveDirector,
  createArchiveDirectorState,
  evaluateArchiveChoreography,
  getArchivePhaseBadge,
  getArchivePhaseLabel,
  getArchivePhaseSpec,
  getArchivePhaseSummary,
  nextArchivePhase,
  selectArchivePhase,
  toggleArchiveAutoCycle,
  type ArchiveActivityPhaseId,
} from '../archiveActivityDirector';

const EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe('archiveActivityDirector', () => {
  it('defines 4 bilingual Living World phases with zero emojis or dingbats', () => {
    expect(ARCHIVE_ACTIVITY_PHASES).toHaveLength(4);
    expect(ARCHIVE_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'query-embed',
      'hnsw-hop',
      'rerank-cross',
      'cited-answer',
    ]);

    for (const phase of ARCHIVE_ACTIVITY_PHASES) {
      expect(phase.durationSec).toBeGreaterThan(2);
      expect(getArchivePhaseLabel(phase.id, 'en').length).toBeGreaterThan(3);
      expect(getArchivePhaseLabel(phase.id, 'vi').length).toBeGreaterThan(3);
      expect(getArchivePhaseBadge(phase.id, 'en').length).toBeGreaterThan(2);
      expect(getArchivePhaseBadge(phase.id, 'vi').length).toBeGreaterThan(2);
      expect(getArchivePhaseSummary(phase.id, 'en').length).toBeGreaterThan(15);
      expect(getArchivePhaseSummary(phase.id, 'vi').length).toBeGreaterThan(15);

      const combined = [
        phase.labelEn,
        phase.labelVi,
        phase.badgeEn,
        phase.badgeVi,
        phase.summaryEn,
        phase.summaryVi,
      ].join(' ');
      expect(EMOJI_OR_DINGBAT_RE.test(combined)).toBe(false);
    }

    expect(getArchivePhaseLabel('hnsw-hop', 'en')).toContain('HNSW');
  });

  it('cycles through all 4 phases deterministically when autoCycle is enabled', () => {
    let state = createArchiveDirectorState('query-embed', true);
    expect(state.phase).toBe('query-embed');
    expect(state.autoCycle).toBe(true);
    expect(state.cycleCount).toBe(0);

    const visited: ArchiveActivityPhaseId[] = [state.phase];
    const totalDuration = ARCHIVE_ACTIVITY_PHASES.reduce((acc, p) => acc + p.durationSec, 0);
    const steps = Math.ceil((totalDuration + 0.5) / 0.05);

    for (let i = 0; i < steps; i++) {
      const prevPhase = state.phase;
      state = advanceArchiveDirector(state, 0.05);
      if (state.phase !== prevPhase) {
        visited.push(state.phase);
      }
    }

    expect(visited).toEqual([
      'query-embed',
      'hnsw-hop',
      'rerank-cross',
      'cited-answer',
      'query-embed',
    ]);
    expect(state.cycleCount).toBe(1);
  });

  it('locks onto manually selected phase and loops elapsed time cleanly', () => {
    const initial = createArchiveDirectorState('query-embed', true);
    let selected = selectArchivePhase(initial, 'hnsw-hop');
    expect(selected.phase).toBe('hnsw-hop');
    expect(selected.phaseElapsedSec).toBe(0);
    expect(selected.autoCycle).toBe(false);

    const spec = getArchivePhaseSpec('hnsw-hop');
    const steps = Math.ceil((spec.durationSec + 1.0) / 0.05);
    for (let i = 0; i < steps; i++) {
      selected = advanceArchiveDirector(selected, 0.05);
    }

    expect(selected.phase).toBe('hnsw-hop');
    expect(selected.phaseElapsedSec).toBeGreaterThanOrEqual(0);
    expect(selected.phaseElapsedSec).toBeLessThan(spec.durationSec);
  });

  it('toggles autoCycle cleanly and advances nextArchivePhase circularly', () => {
    const s0 = createArchiveDirectorState('rerank-cross', false);
    const s1 = toggleArchiveAutoCycle(s0);
    expect(s1.autoCycle).toBe(true);
    expect(s1.phase).toBe('rerank-cross');
    expect(toggleArchiveAutoCycle(s1).autoCycle).toBe(false);

    expect(nextArchivePhase('query-embed')).toBe('hnsw-hop');
    expect(nextArchivePhase('hnsw-hop')).toBe('rerank-cross');
    expect(nextArchivePhase('rerank-cross')).toBe('cited-answer');
    expect(nextArchivePhase('cited-answer')).toBe('query-embed');
  });

  it('clamps large or invalid delta times strictly to [0, 0.05]', () => {
    const s0 = createArchiveDirectorState('query-embed', true);
    expect(advanceArchiveDirector(s0, 0)).toBe(s0);
    expect(advanceArchiveDirector(s0, -1)).toBe(s0);
    expect(advanceArchiveDirector(s0, Number.NaN)).toBe(s0);
    expect(advanceArchiveDirector(s0, Number.POSITIVE_INFINITY)).toBe(s0);

    const sClamped = advanceArchiveDirector(s0, 99.0);
    expect(sClamped.phaseElapsedSec).toBeCloseTo(0.05, 5);
  });

  it('produces distinct bounded choreography signatures for each of the 4 phases', () => {
    const embedFrame = evaluateArchiveChoreography({
      phase: 'query-embed',
      phaseElapsedSec: 2.2,
      autoCycle: true,
      cycleCount: 0,
    });
    const hopFrame = evaluateArchiveChoreography({
      phase: 'hnsw-hop',
      phaseElapsedSec: 1.8,
      autoCycle: false,
      cycleCount: 0,
    });
    const rerankFrame = evaluateArchiveChoreography({
      phase: 'rerank-cross',
      phaseElapsedSec: 2.4,
      autoCycle: false,
      cycleCount: 0,
    });
    const citedFrame = evaluateArchiveChoreography({
      phase: 'cited-answer',
      phaseElapsedSec: 2.6,
      autoCycle: false,
      cycleCount: 0,
    });

    // Phase 1: Query Embed -> typing high + query orb visible & launching
    expect(embedFrame.queryOrbVisible).toBe(true);
    expect(embedFrame.architectTypingIntensity).toBeGreaterThan(0.65);
    expect(embedFrame.queryOrbProgress).toBeGreaterThan(0.3);

    // Phase 2: HNSW Hop -> cosine retrieval beams & gesturing peak
    expect(hopFrame.cosineBeamStrength).toBeGreaterThan(0.8);
    expect(hopFrame.architectGestureIntensity).toBeGreaterThan(0.8);
    expect(hopFrame.probeActiveIntensity).toBe(1.0);

    // Phase 3: Rerank Cross -> amber precision halos & background dimming peak
    expect(rerankFrame.rerankHaloStrength).toBeGreaterThan(0.85);
    expect(rerankFrame.nonTopKDimFactor).toBeGreaterThan(0.65);

    // Phase 4: Cited Answer -> emerald grounding beams & hallucination-zero seal peak
    expect(citedFrame.citationReturnStrength).toBeGreaterThan(0.85);
    expect(citedFrame.hallucinationSealStrength).toBeGreaterThan(0.85);

    for (const f of [embedFrame, hopFrame, rerankFrame, citedFrame]) {
      expect(f.phaseProgress).toBeGreaterThanOrEqual(0);
      expect(f.phaseProgress).toBeLessThanOrEqual(1);
      expect(f.cosineBeamStrength).toBeGreaterThanOrEqual(0);
      expect(f.cosineBeamStrength).toBeLessThanOrEqual(1);
      expect(f.rerankHaloStrength).toBeGreaterThanOrEqual(0);
      expect(f.rerankHaloStrength).toBeLessThanOrEqual(1);
      expect(f.citationReturnStrength).toBeGreaterThanOrEqual(0);
      expect(f.citationReturnStrength).toBeLessThanOrEqual(1);
      expect(f.hallucinationSealStrength).toBeGreaterThanOrEqual(0);
      expect(f.hallucinationSealStrength).toBeLessThanOrEqual(1);
      expect(f.nonTopKDimFactor).toBeGreaterThanOrEqual(0);
      expect(f.nonTopKDimFactor).toBeLessThanOrEqual(1);
    }
  });
});
