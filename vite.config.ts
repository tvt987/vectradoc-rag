import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const DEFERRED_PRELOAD_PATTERNS = [
  'three-',
  'observatory-3d',
  'workbench-',
  'project-docs',
  'ProjectDocsDrawer',
] as const;

export function filterModulePreloadDeps(deps: string[]): string[] {
  return deps.filter(
    (dep) => !DEFERRED_PRELOAD_PATTERNS.some((pattern) => dep.includes(pattern)),
  );
}

export function resolveManualChunk(id: string): string | undefined {
  // Rule 5: Normalize Windows backslashes so vendor chunks never collapse into index.js
  const n = id.split('\\').join('/');

  if (
    n.includes('node_modules/react/') ||
    n.includes('node_modules/react-dom/') ||
    n.includes('node_modules/scheduler/')
  ) {
    return 'react-vendor';
  }
  // Split Three.js core vs renderer/controls so every chunk stays cleanly < 500 KB (0 Vite warnings)
  if (n.includes('node_modules/three/build/three.core')) {
    return 'three-core';
  }
  if (n.includes('node_modules/three/')) {
    return 'three-renderer';
  }
  // Strictly isolate WebGL2 3D Observatory stage, scene, graphics, tour & Web Audio foley
  if (
    n.includes('/src/graphics/') ||
    n.includes('/src/scene/') ||
    n.includes('/src/components/HnswObservatoryStage') ||
    n.includes('/src/engines/archiveActivityDirector') ||
    n.includes('/src/engines/observatoryTourDirector') ||
    n.includes('/src/engines/ragAudioFoley')
  ) {
    return 'observatory-3d';
  }
  // Isolate 4-file Engineering Documentation Dossier into on-demand lazy chunk
  if (
    n.includes('/src/components/ProjectDocsDrawer') ||
    n.includes('/docs/')
  ) {
    return 'project-docs';
  }
  // Secondary analytical labs (loaded strictly on tab/modal activation)
  if (
    n.includes('/src/components/StrategyComparatorPanel') ||
    n.includes('/src/components/EvalSuitePanel') ||
    n.includes('/src/components/KnowledgeGraphView') ||
    n.includes('/src/components/ChunkingEvalLab') ||
    n.includes('/src/components/RagSecurityRegressionLab') ||
    n.includes('/src/components/ByokDrawer') ||
    n.includes('/src/components/CustomDocModal') ||
    n.includes('/src/engines/pdfParserEngine') ||
    n.includes('/src/engines/byokLlmEngine') ||
    n.includes('/src/engines/knowledgeGraphEngine') ||
    n.includes('/src/engines/chunkingLabEngine') ||
    n.includes('/src/engines/strategyComparatorEngine') ||
    n.includes('/src/engines/evalHarnessEngine') ||
    n.includes('/src/data/evalDataset')
  ) {
    return 'workbench-labs';
  }
  // Below-the-fold coupled workbench shell (mounted strictly after initial hero paint)
  if (
    n.includes('/src/components/DeepWorkbench') ||
    n.includes('/src/components/CenterWorkspacePane') ||
    n.includes('/src/components/LeftCorpusPane') ||
    n.includes('/src/components/RightInspectorPane') ||
    n.includes('/src/components/DocumentChunkMinimap') ||
    n.includes('/src/engines/faithfulnessEngine') ||
    n.includes('/src/engines/exportUtils')
  ) {
    return 'workbench-deep';
  }
  return undefined;
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    modulePreload: {
      resolveDependencies: (_filename, deps) => filterModulePreloadDeps(deps),
    },
    rollupOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globals: false,
  },
});
