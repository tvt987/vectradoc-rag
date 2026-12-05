export {
  ClinicalDaylightPMREM,
  ObsidianLabPMREM,
  type StudioPmremRig,
} from './proceduralPmrem';

export {
  DisposableRegistry,
  createItalianTravertinePbr,
  createArchitecturalWoodPbr,
  createBrushedMetalPbr,
  createOpticalBreadboardPbr,
  type DisposableResource,
  type PbrTextureStack,
} from './proceduralPbrFoundry';

export {
  createHnswStrataGlassMaterial,
  createRrfBeamFlowMaterial,
  createVolumetricFieldMaterial,
  createSectionCutawayMaterial,
  createAirlockGateShockwaveMaterial,
} from './glslShaderLibrary';

export {
  detectRenderTier,
  createScratchPool,
  clampDeltaTime,
  inspectSceneTelemetry,
  publishStageMetrics,
  StudioStageRuntime,
  type RenderTier,
  type TvtStageMetrics,
  type StageScratchPool,
  type StudioStageRuntimeOptions,
  type StageFrameCallback,
} from './studioStageRuntime';

export {
  projectWorldToViewport,
  SectionPlaneController,
  type Vec3Tuple,
  type ProjectedPoint2D,
} from './spatialToolsOverlay';

export {
  applyWorldBoxUVs,
  createFacetedCrystalGeometry,
  createQueryBeaconFinialGeometry,
  createContactShadowTexture,
} from './geometryUtils';
