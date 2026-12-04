/**
 * Wave 9 VIP Pro Ultra & 60 FPS Smoothness Runtime Primitives
 */

export interface FrameTelemetrySample {
  fps: number;
  frameTimeMs: number;
}

export interface FrameTelemetryMeter {
  recordFrame: (nowMs: number) => FrameTelemetrySample | null;
  reset: (nowMs?: number) => void;
}

export function clampFrameDeltaSeconds(
  nowMs: number,
  lastMs: number,
  maxDtSec = 0.05
): number {
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastMs)) return 0;
  const rawSec = (nowMs - lastMs) / 1000;
  if (rawSec <= 0) return 0;
  return Math.min(rawSec, maxDtSec);
}

export function frameRateIndependentLerp(rate: number, dtSec: number): number {
  const safeDt = Math.min(Math.max(dtSec, 0), 0.05);
  const safeRate = Math.max(0, rate);
  return 1 - Math.exp(-safeRate * safeDt);
}

export function clampDevicePixelRatio(rawDpr?: number, maxDpr = 2): number {
  const candidate =
    typeof rawDpr === 'number' && Number.isFinite(rawDpr)
      ? rawDpr
      : typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1;
  return Math.min(Math.max(candidate, 1), maxDpr);
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function' && el.getAttribute('contenteditable') === 'true') {
    return true;
  }
  return false;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createFrameTelemetryMeter(windowMs = 500): FrameTelemetryMeter {
  let windowStartMs: number | null = null;
  let frameCount = 0;

  return {
    recordFrame(nowMs: number): FrameTelemetrySample | null {
      if (!Number.isFinite(nowMs)) return null;
      if (windowStartMs === null) {
        windowStartMs = nowMs;
        frameCount = 0;
        return null;
      }
      frameCount += 1;
      const elapsed = nowMs - windowStartMs;
      if (elapsed < windowMs) return null;

      const fps = Math.max(1, Math.min(240, Math.round((frameCount * 1000) / elapsed)));
      const frameTimeMs = Number((elapsed / frameCount).toFixed(1));
      windowStartMs = nowMs;
      frameCount = 0;
      return { fps, frameTimeMs };
    },
    reset(nowMs?: number): void {
      windowStartMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : null;
      frameCount = 0;
    },
  };
}
