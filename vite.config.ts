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
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          if (
            id.includes('/src/components/CenterWorkspacePane') ||
            id.includes('\\src\\components\\CenterWorkspacePane') ||
            id.includes('/src/components/DocumentChunkMinimap') ||
            id.includes('\\src\\components\\DocumentChunkMinimap')
          ) {
            return 'workspace-pane';
          }
          if (
            id.includes('/src/components/RightInspectorPane') ||
            id.includes('\\src\\components\\RightInspectorPane') ||
            id.includes('/src/components/LeftCorpusPane') ||
            id.includes('\\src\\components\\LeftCorpusPane')
          ) {
            return 'inspector-panes';
          }
          if (id.includes('/src/data/corpusDocuments')) {
            return 'corpus-data';
          }
          if (
            id.includes('/src/engines/chunkingEngine') ||
            id.includes('/src/engines/hybridRetrievalEngine') ||
            id.includes('/src/engines/citationSynthesisEngine') ||
            id.includes('/src/engines/faithfulnessEngine') ||
            id.includes('/src/engines/piiGuardEngine') ||
            id.includes('/src/engines/tokenizer')
          ) {
            return 'rag-core-engines';
          }
          if (id.includes('/src/i18n/translations')) {
            return 'i18n-locales';
          }
          if (id.includes('/src/engines/pdfParserEngine')) {
            return 'pdf-parser-engine';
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
