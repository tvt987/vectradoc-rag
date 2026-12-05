import * as THREE from 'three';

export type Vec3Tuple = readonly [number, number, number];

export interface ProjectedPoint2D {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly behindCamera: boolean;
}

export function projectWorldToViewport(
  worldPos: Vec3Tuple,
  camera: THREE.Camera,
  viewportWidth: number,
  viewportHeight: number,
  scratch: THREE.Vector3,
  marginPx = 24,
): ProjectedPoint2D {
  scratch.set(worldPos[0], worldPos[1], worldPos[2]);
  scratch.project(camera);
  const behindCamera = scratch.z > 1 || scratch.z < -1;
  const x = (scratch.x * 0.5 + 0.5) * viewportWidth;
  const y = (-scratch.y * 0.5 + 0.5) * viewportHeight;
  const visible =
    !behindCamera &&
    x >= -marginPx &&
    x <= viewportWidth + marginPx &&
    y >= -marginPx &&
    y <= viewportHeight + marginPx;
  return { x, y, visible, behindCamera };
}

export interface SectionPlaneState {
  readonly active: boolean;
  readonly currentY: number;
  readonly targetY: number;
}

export class SectionPlaneController {
  private readonly cutawayMaterials = new Set<THREE.ShaderMaterial>();
  private readonly maxElevation: number;
  private active = false;
  private targetY: number;
  private currentY: number;

  public constructor(maxElevation = 12) {
    this.maxElevation = maxElevation;
    this.targetY = maxElevation;
    this.currentY = maxElevation;
  }

  public registerCutawayMaterial(mat: THREE.ShaderMaterial): void {
    this.cutawayMaterials.add(mat);
    this.applyMaterial(mat);
  }

  public setCutaway(elevationY: number | null): void {
    if (elevationY === null) {
      this.active = false;
      this.targetY = this.maxElevation;
    } else {
      this.active = true;
      this.targetY = elevationY;
    }
  }

  public update(dt: number, speed = 8.5): SectionPlaneState {
    const alpha = 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
    this.currentY += (this.targetY - this.currentY) * alpha;
    for (const mat of this.cutawayMaterials) {
      this.applyMaterial(mat);
    }
    return {
      active: this.active,
      currentY: this.currentY,
      targetY: this.targetY,
    };
  }

  private applyMaterial(mat: THREE.ShaderMaterial): void {
    const plane = mat.uniforms.uClipPlane?.value as THREE.Vector4 | undefined;
    if (plane) {
      plane.set(0, -1, 0, this.currentY);
    }
    if (mat.uniforms.uCutEnabled) {
      const enabled = this.active || Math.abs(this.currentY - this.maxElevation) > 0.12;
      mat.uniforms.uCutEnabled.value = enabled ? 1.0 : 0.0;
    }
  }
}
