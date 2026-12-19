import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps every asset path relative, so the same build works at
// /sql-lab/ on GitHub Pages, at a custom domain root, or opened from disk.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          sqljs: ['sql.js'],
          editor: ['codemirror', '@codemirror/lang-sql', '@codemirror/view', '@codemirror/state', '@codemirror/commands'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
