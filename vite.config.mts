import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode}) => ({
  root: 'example',
  plugins: [react({babel: {plugins: ['react-native-reanimated/plugin']}})],
  resolve: {
    alias: [{find: /^react-native$/, replacement: 'react-native-web'}],
    extensions: ['.web.mjs', '.mjs', '.web.js', '.js', '.web.ts', '.ts', '.web.tsx', '.tsx', '.json'],
  },
  define: {
    __DEV__: mode !== 'production',
    global: 'globalThis',
    'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
    'process.env.JEST_WORKER_ID': 'undefined',
  },
  optimizeDeps: {
    esbuildOptions: {resolveExtensions: ['.web.tsx', '.tsx', '.web.ts', '.ts', '.web.jsx', '.jsx', '.web.js', '.js', '.mjs', '.json']},
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Reanimated 3.6 has require() calls inside its published ES modules.
    commonjsOptions: {transformMixedEsModules: true},
  },
}));
