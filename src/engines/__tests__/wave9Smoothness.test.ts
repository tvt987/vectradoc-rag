import { describe, expect, it } from 'vitest';
import {
  clampDevicePixelRatio,
  clampFrameDeltaSeconds,
  createFrameTelemetryMeter,
  frameRateIndependentLerp,
  isEditableKeyboardTarget,
  prefersReducedMotion,
} from '../wave9Smoothness';

describe('Wave 9 VIP Pro Ultra & 60 FPS Smoothness Primitives', () => {
  it('clamps frame delta to <= 0.05s to prevent HNSW photon jumps after tab switch', () => {
    expect(clampFrameDeltaSeconds(1016.6, 1000)).toBeCloseTo(0.0166, 4);
    expect(clampFrameDeltaSeconds(7200, 1000)).toBe(0.05);
    expect(clampFrameDeltaSeconds(900, 1000)).toBe(0);
    expect(clampFrameDeltaSeconds(Number.NaN, 1000)).toBe(0);
  });

  it('produces identical exponential query-star glide on 60Hz and 120Hz displays', () => {
    const step60 = frameRateIndependentLerp(8.8, 1 / 60);
    const step120 = frameRateIndependentLerp(8.8, 1 / 120);
    const twoSteps120 = 1 - (1 - step120) * (1 - step120);
    expect(twoSteps120).toBeCloseTo(step60, 6);
  });

  it('caps devicePixelRatio between 1 and 2', () => {
    expect(clampDevicePixelRatio(3)).toBe(2);
    expect(clampDevicePixelRatio(1.5)).toBe(1.5);
    expect(clampDevicePixelRatio(0.5)).toBe(1);
  });

  it('throttles FPS telemetry updates to >= 500ms windows and resets cleanly on resume', () => {
    const meter = createFrameTelemetryMeter(500);
    expect(meter.recordFrame(1000)).toBeNull();
    let count = 0;
    let last: { fps: number; frameTimeMs: number } | null = null;
    for (let i = 1; i <= 30; i += 1) {
      const s = meter.recordFrame(1000 + i * 16.67);
      if (s) {
        count += 1;
        last = s;
      }
    }
    expect(count).toBe(1);
    expect(last?.fps).toBeGreaterThanOrEqual(55);
    expect(last?.fps).toBeLessThanOrEqual(65);
    meter.reset(12000);
    expect(meter.recordFrame(12016.67)).toBeNull();
  });

  it('ignores single-key studio shortcuts inside editable form elements', () => {
    expect(isEditableKeyboardTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(
      isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)
    ).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);
    expect(isEditableKeyboardTarget(null)).toBe(false);
  });

  it('safely detects prefers-reduced-motion across browser and headless test runtimes', () => {
    expect(typeof prefersReducedMotion()).toBe('boolean');
  });
});
