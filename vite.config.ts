import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Rule 5: Normalize Windows backslashes so vendor chunks never collapse into index.js
          const n = id.split('\\').join('/');

          if (
            n.includes('node_modules/react/') ||
            n.includes('node_modules/react-dom/') ||
            n.includes('node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (n.includes('node_modules/three/')) {
            return 'three-vendor';
          }
          if (
            n.includes('preload-helper') ||
            n.includes('/src/graphics/') ||
            n.includes('/src/scene/') ||
            n.includes('/src/components/HnswObservatoryStage') ||
            n.includes('/src/components/Icons') ||
            n.includes('/src/engines/archiveActivityDirector') ||
            n.includes('/src/engines/vectorNebula3DEngine') ||
            n.includes('/src/engines/ragSecurityRegressionEngine') ||
            n.includes('/src/engines/hybridRetrievalEngine') ||
            n.includes('/src/engines/chunkingEngine') ||
            n.includes('/src/engines/citationSynthesisEngine') ||
            n.includes('/src/engines/piiGuardEngine') ||
            n.includes('/src/engines/textTokenizer') ||
            n.includes('/src/engines/wave9Smoothness') ||
            n.includes('/src/data/corpusDocuments')
          ) {
            return 'observatory-3d';
          }
          // Rule 5: Bundle ALL below-the-fold labs, drawers & modals into ONE single workbench-deep chunk!
          if (
            n.includes('/src/components/DeepWorkbench') ||
            n.includes('/src/components/CenterWorkspacePane') ||
            n.includes('/src/components/LeftCorpusPane') ||
            n.includes('/src/components/RightInspectorPane') ||
            n.includes('/src/components/DocumentChunkMinimap') ||
            n.includes('/src/components/StrategyComparatorPanel') ||
            n.includes('/src/components/EvalSuitePanel') ||
            n.includes('/src/components/KnowledgeGraphView') ||
            n.includes('/src/components/ChunkingEvalLab') ||
            n.includes('/src/components/RagSecurityRegressionLab') ||
            n.includes('/src/components/ByokDrawer') ||
            n.includes('/src/components/CustomDocModal') ||
            n.includes('/src/components/VectorNebula3D') ||
            n.includes('/src/engines/pdfParserEngine') ||
            n.includes('/src/engines/byokLlmEngine') ||
            n.includes('/src/engines/knowledgeGraphEngine') ||
            n.includes('/src/engines/chunkingLabEngine') ||
            n.includes('/src/engines/strategyComparatorEngine') ||
            n.includes('/src/engines/evalHarnessEngine') ||
            n.includes('/src/engines/exportUtils') ||
            n.includes('/src/data/evalDataset')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globals: false,
  },
});
