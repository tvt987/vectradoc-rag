import * as THREE from 'three';

/* ============================================================================
 * 1. HnswStrataGlassGLSL
 * Engraved architectural glass tier planes (L0..L3) with etched vector-metric
 * concentric & hexagonal calibration grids, Schlick Fresnel sheen, and live
 * semantic query ripple wave propagating from the projected Query Beacon.
 * ============================================================================ */

export const HNSW_STRATA_GLASS_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const HNSW_STRATA_GLASS_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uLayerIndex;
  uniform float uRadius;
  uniform float uDarkMode;
  uniform vec2 uQueryOriginXZ;
  uniform vec3 uGlassTint;
  uniform vec3 uGridColor;
  uniform vec3 uPulseColor;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec2 p = vWorldPos.xz;
    float r = length(p);
    float normR = r / max(uRadius, 0.01);
    if (normR > 1.0) discard;

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.001), 3.0);

    // Concentric calibration rings + 12 radial azimuth ticks
    float rings = smoothstep(0.955, 0.992, abs(cos(normR * 3.14159265 * 4.0)));
    float angle = atan(p.y, p.x);
    float spokes = smoothstep(0.986, 0.998, abs(cos(angle * 6.0))) * smoothstep(0.14, 0.30, normR);

    // Subtle orthogonal metric micro-grid
    vec2 gridCell = abs(fract(p * 0.75 + 0.5) - 0.5) / 0.5;
    float orthoLine = max(
      1.0 - smoothstep(0.0, 0.035, 1.0 - gridCell.x),
      1.0 - smoothstep(0.0, 0.035, 1.0 - gridCell.y)
    ) * 0.35;

    // Chamfered architectural glass rim highlight
    float edgeRim = smoothstep(0.935, 0.995, normR);

    // Expanding semantic query sonar ripple
    float qDist = length(p - uQueryOriginXZ);
    float wavePhase = fract(uTime * 0.32 - uLayerIndex * 0.14);
    float waveR = wavePhase * (uRadius * 1.45);
    float sonar = exp(-pow((qDist - waveR) * 2.8, 2.0)) * (1.0 - wavePhase);

    float etch = clamp(rings * 0.72 + spokes * 0.52 + orthoLine + edgeRim * 0.95, 0.0, 1.0);

    vec3 baseCol = mix(uGlassTint, uGridColor, etch * 0.78);
    baseCol += uPulseColor * (sonar * (0.62 + 0.45 * uDarkMode) + edgeRim * 0.25);
    baseCol += mix(vec3(0.95, 0.97, 1.0), vec3(0.45, 0.68, 0.95), uDarkMode) * fresnel * 0.35;

    float baseAlpha = uOpacity + etch * 0.24 + fresnel * 0.18 + sonar * 0.24 + edgeRim * 0.28;
    gl_FragColor = vec4(baseCol, clamp(baseAlpha, 0.08, 0.84));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createHnswStrataGlassMaterial(opts: {
  layerIndex: number;
  radius: number;
  glassTintHex: string;
  gridColorHex: string;
  pulseColorHex: string;
  opacity?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: HNSW_STRATA_GLASS_VERTEX,
    fragmentShader: HNSW_STRATA_GLASS_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uLayerIndex: { value: opts.layerIndex },
      uRadius: { value: opts.radius },
      uDarkMode: { value: 0.0 },
      uQueryOriginXZ: { value: new THREE.Vector2(0, 0) },
      uGlassTint: { value: new THREE.Color(opts.glassTintHex) },
      uGridColor: { value: new THREE.Color(opts.gridColorHex) },
      uPulseColor: { value: new THREE.Color(opts.pulseColorHex) },
      uOpacity: { value: opts.opacity ?? 0.2 },
    },
  });
  mat.userData.tvtCustomShader = 'HnswStrataGlassGLSL';
  return mat;
}

/* ============================================================================
 * 2. RrfBeamFlowGLSL
 * Dual-channel BM25 (warm terracotta-amber 1-alpha) + Dense Cosine (cool
 * Prussian-indigo/cyan alpha) braided Reciprocal Rank Fusion conduit shader.
 * ============================================================================ */

export const RRF_BEAM_FLOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const RRF_BEAM_FLOW_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform float uIntensity;
  uniform float uIsBreach;
  uniform float uDarkMode;
  uniform vec3 uBm25Color;
  uniform vec3 uVectorColor;
  uniform vec3 uRrfGoldColor;
  uniform vec3 uBreachColor;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float core = pow(max(abs(dot(N, V)), 0.05), 0.55);

    // Braided dual helical channels along conduit length vUv.x
    float flow = fract(vUv.x * 2.4 - uTime * (0.75 + uIntensity * 0.45));
    float packet = smoothstep(0.0, 0.65, flow) * smoothstep(1.0, 0.78, flow);
    float helixBm25 = 0.5 + 0.5 * sin(vUv.x * 22.0 + vUv.y * 6.28318 - uTime * 3.8);
    float helixVec = 0.5 + 0.5 * sin(vUv.x * 22.0 - vUv.y * 6.28318 - uTime * 3.8 + 3.14159);

    vec3 bm25Part = uBm25Color * (1.0 - uAlpha) * (0.55 + 0.75 * helixBm25);
    vec3 vecPart = uVectorColor * uAlpha * (0.55 + 0.75 * helixVec);
    vec3 fused = (bm25Part + vecPart) * 1.25 + uRrfGoldColor * packet * 0.92;

    if (uIsBreach > 0.5) {
      float alarm = 0.65 + 0.35 * sin(uTime * 9.0 + vUv.x * 14.0);
      fused = uBreachColor * (1.1 + packet * 1.2) * alarm;
    }

    float endTaper = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    float boost = mix(1.0, 1.28, uDarkMode);
    float alpha = clamp((0.46 + packet * 0.48) * core * endTaper * (0.72 + uIntensity * 0.35), 0.12, 0.96);

    gl_FragColor = vec4(fused * boost, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createRrfBeamFlowMaterial(opts?: {
  alpha?: number;
  intensity?: number;
  isBreach?: boolean;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: RRF_BEAM_FLOW_VERTEX,
    fragmentShader: RRF_BEAM_FLOW_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: opts?.alpha ?? 0.5 },
      uIntensity: { value: opts?.intensity ?? 1.0 },
      uIsBreach: { value: opts?.isBreach ? 1.0 : 0.0 },
      uDarkMode: { value: 0.0 },
      uBm25Color: { value: new THREE.Color('#c2591a') },
      uVectorColor: { value: new THREE.Color('#1d4ed8') },
      uRrfGoldColor: { value: new THREE.Color('#d99b26') },
      uBreachColor: { value: new THREE.Color('#e11d48') },
    },
  });
  mat.userData.tvtCustomShader = 'RrfBeamFlowGLSL';
  return mat;
}

/* ============================================================================
 * 3. VolumetricFieldGLSL
 * Cross-Encoder Reranking Elevation Spotlight Cone & Provenance Energy Field.
 * ============================================================================ */

export const VOLUMETRIC_FIELD_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const VOLUMETRIC_FIELD_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  uniform float uOpacity;
  uniform float uActive;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.0);
    float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
    float scanBands = 0.55 + 0.45 * sin(vUv.y * 28.0 - uTime * 3.4);
    float rays = 0.65 + 0.35 * cos(vUv.x * 37.699 + uTime * 0.6);

    vec3 col = mix(uPrimaryColor, uAccentColor, fresnel * 0.6 + (1.0 - vUv.y) * 0.4);
    col *= 0.85 + scanBands * 0.35;
    float alpha = clamp((0.28 + fresnel * 0.58) * verticalFade * rays * uOpacity * uActive, 0.0, 0.68);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createVolumetricFieldMaterial(opts?: {
  primaryColorHex?: string;
  accentColorHex?: string;
  opacity?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: VOLUMETRIC_FIELD_VERTEX,
    fragmentShader: VOLUMETRIC_FIELD_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(opts?.primaryColorHex ?? '#2563eb') },
      uAccentColor: { value: new THREE.Color(opts?.accentColorHex ?? '#d99b26') },
      uOpacity: { value: opts?.opacity ?? 0.42 },
      uActive: { value: 1.0 },
    },
  });
  mat.userData.tvtCustomShader = 'VolumetricFieldGLSL';
  return mat;
}

/* ============================================================================
 * 4. SectionCutawayGLSL
 * Hallucination-Guard Architectural Plinth & Grounding Vault Section Cutaway
 * with crisp brushed-gold cut-edge bevel rim and drafted architectural poche.
 * ============================================================================ */

export const SECTION_CUTAWAY_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SECTION_CUTAWAY_FRAGMENT = /* glsl */ `
  uniform vec4 uClipPlane;
  uniform float uCutEnabled;
  uniform float uRimWidth;
  uniform vec3 uBaseColor;
  uniform vec3 uPocheColor;
  uniform vec3 uRimColor;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    float clipDist = dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w;
    if (uCutEnabled > 0.5 && clipDist < 0.0) {
      discard;
    }

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);
    float rimMask = uCutEnabled > 0.5 ? (1.0 - smoothstep(0.0, max(uRimWidth, 0.02), clipDist)) : 0.0;

    vec3 col;
    if (!gl_FrontFacing && uCutEnabled > 0.5) {
      float hatch = 0.90 + 0.10 * sin((vWorldPos.x + vWorldPos.z) * 18.0);
      col = mix(uPocheColor * hatch, uRimColor * 1.18, rimMask * 0.9);
    } else {
      float diff = max(dot(N, L), 0.0);
      vec3 H = normalize(V + L);
      float spec = pow(max(dot(N, H), 0.0), 34.0) * 0.24;
      float hemi = 0.5 + 0.5 * N.y;
      vec3 lit = uBaseColor * (uAmbientColor * (0.48 + 0.44 * hemi) + uSunColor * diff * 0.82) + uSunColor * spec;
      col = mix(lit, uRimColor * 1.25, rimMask);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSectionCutawayMaterial(opts?: {
  baseColorHex?: string;
  pocheColorHex?: string;
  rimColorHex?: string;
  rimWidth?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: SECTION_CUTAWAY_VERTEX,
    fragmentShader: SECTION_CUTAWAY_FRAGMENT,
    uniforms: {
      uClipPlane: { value: new THREE.Vector4(0, -1, 0, 12.0) },
      uCutEnabled: { value: 0.0 },
      uRimWidth: { value: opts?.rimWidth ?? 0.14 },
      uBaseColor: { value: new THREE.Color(opts?.baseColorHex ?? '#dfd8cc') },
      uPocheColor: { value: new THREE.Color(opts?.pocheColorHex ?? '#1e293b') },
      uRimColor: { value: new THREE.Color(opts?.rimColorHex ?? '#d49a3a') },
      uSunDirection: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSunColor: { value: new THREE.Color('#fff5e4') },
      uAmbientColor: { value: new THREE.Color('#b6c8e0') },
    },
  });
  mat.userData.tvtCustomShader = 'SectionCutawayGLSL';
  return mat;
}

/* ============================================================================
 * 5. AirlockGateShockwaveGLSL (Squadron 11F Frontier Shader #2)
 * Hexagonal optical faithfulness-guard containment shield with directional
 * impact ripple flaring crimson on breach or emerald lock on clean quarantine.
 * ============================================================================ */

export const AIRLOCK_SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const AIRLOCK_SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uBlocked;
  uniform float uActive;
  uniform vec2 uImpactUv;
  uniform float uImpactTime;
  uniform vec3 uSafeColor;
  uniform vec3 uThreatColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  float hexLattice(vec2 p) {
    p *= 12.0;
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float edge = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.41, 0.49, edge);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);
    float hex = hexLattice(vUv * vec2(2.2, 1.4));

    float age = fract((uTime - uImpactTime) * 0.55);
    float distUv = length(vUv - uImpactUv);
    float ripple = exp(-pow((distUv - age * 0.95) * 14.0, 2.0)) * (1.0 - age);
    float scan = 0.5 + 0.5 * sin(vWorldPos.y * 8.0 - uTime * 3.8);

    vec3 baseCol = mix(uSafeColor, uThreatColor, uBlocked);
    vec3 col = baseCol * (0.85 + hex * 0.85 + ripple * 1.85 + scan * 0.16);
    float alpha = clamp((fresnel * 0.68 + hex * 0.28 + ripple * 0.55) * uActive, 0.04, 0.88);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAirlockGateShockwaveMaterial(opts?: {
  blocked?: boolean;
  active?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: AIRLOCK_SHOCKWAVE_VERTEX,
    fragmentShader: AIRLOCK_SHOCKWAVE_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uBlocked: { value: opts?.blocked ? 1.0 : 0.0 },
      uActive: { value: opts?.active ?? 0.55 },
      uImpactUv: { value: new THREE.Vector2(0.5, 0.5) },
      uImpactTime: { value: 0 },
      uSafeColor: { value: new THREE.Color('#059669') },
      uThreatColor: { value: new THREE.Color('#e11d48') },
    },
  });
  mat.userData.tvtCustomShader = 'AirlockGateShockwaveGLSL';
  return mat;
}
