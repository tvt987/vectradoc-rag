import * as THREE from 'three';

export interface StudioPmremRig {
  readonly texture: THREE.Texture;
  applyToScene(scene: THREE.Scene, intensity?: number): void;
  dispose(): void;
}

interface EnvPanelSpec {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function buildPmremFromStudioScene(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvPanelSpec[],
  sigma = 0.032,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(48, 28, 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldDir;
      void main() {
        float h = vWorldDir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon * 0.78, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  disposables.push(domeGeo, domeMat);

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);

  for (const spec of panels) {
    const col = new THREE.Color(spec.colorHex).multiplyScalar(spec.intensity);
    const panelMat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(planeGeo, panelMat);
    mesh.position.set(spec.position[0], spec.position[1], spec.position[2]);
    mesh.scale.set(spec.size[0], spec.size[1], 1);
    mesh.lookAt(spec.lookAt[0], spec.lookAt[1], spec.lookAt[2]);
    envScene.add(mesh);
    disposables.push(panelMat);
  }

  const target = pmrem.fromScene(envScene, sigma);
  for (const item of disposables) item.dispose();
  return target;
}

class SinglePresetPMREM implements StudioPmremRig {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly defaultIntensity: number;
  private isDisposed = false;

  public constructor(target: THREE.WebGLRenderTarget, defaultIntensity: number) {
    this.target = target;
    this.defaultIntensity = defaultIntensity;
  }

  public get texture(): THREE.Texture {
    return this.target.texture;
  }

  /** Rule 10: dirty-check scene.environment so materials are never invalidated redundantly. */
  public applyToScene(scene: THREE.Scene, intensity = this.defaultIntensity): void {
    if (this.isDisposed) return;
    if (scene.environment !== this.target.texture) {
      scene.environment = this.target.texture;
    }
    scene.environmentIntensity = intensity;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.target.dispose();
  }
}

/**
 * Cool Ivory & Prussian-Indigo Architectural Library-Archive Daylight Gallery IBL.
 * Crisp skylight coffer + sunlit travertine bounce + indigo gallery rim reflections.
 */
export class ClinicalDaylightPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#c8d7eb',
      '#edf1f7',
      '#cfc8bc',
      [
        // Sunlit museum skylight coffer overhead
        { position: [0, 24, 2], lookAt: [0, 0, 0], size: [26, 22], colorHex: '#ffffff', intensity: 2.95 },
        // Warm oak/clerestory directional morning gallery window
        { position: [21, 13, 10], lookAt: [0, 1, 0], size: [16, 11], colorHex: '#fff5e4', intensity: 2.85 },
        // Cool Prussian-indigo sky fill opposite window for crisp crystal facet contrast
        { position: [-21, 10, -8], lookAt: [0, 1, 0], size: [18, 12], colorHex: '#bcd4f5', intensity: 2.05 },
        // Soft sunlit oak-travertine floor bounce
        { position: [0, -14, 6], lookAt: [0, 0, 0], size: [24, 18], colorHex: '#ded5c5', intensity: 1.05 },
      ],
      0.036,
    );
    pmrem.dispose();
    super(target, 0.96);
  }
}

/**
 * Espresso-Obsidian, Burnished Terracotta & Warm Ivory-Gold Nocturne Archive IBL.
 * High-contrast dark editorial lighting toggle for dramatic A/B lighting inspection.
 */
export class ObsidianLabPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#0b101d',
      '#171e30',
      '#0a0c12',
      [
        // Warm museum cove lightbars overhead
        { position: [-7, 22, 0], lookAt: [-7, 0, 0], size: [3.2, 26], colorHex: '#ffebd2', intensity: 3.9 },
        { position: [7, 22, 0], lookAt: [7, 0, 0], size: [3.2, 26], colorHex: '#c6dcff', intensity: 3.6 },
        // Burnished terracotta-amber archival kicker
        { position: [20, 7, 12], lookAt: [0, 1, 0], size: [15, 5.5], colorHex: '#f59e56', intensity: 2.9 },
        // Cool indigo-cyan perimeter rim
        { position: [-20, 8, -11], lookAt: [0, 1, 0], size: [18, 5.0], colorHex: '#60a5fa', intensity: 2.6 },
      ],
      0.022,
    );
    pmrem.dispose();
    super(target, 1.0);
  }
}
