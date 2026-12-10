import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  plugins: [react()],
  // src is a symlink to ../demo/src. Without this, imports resolve from
  // ../demo/node_modules (Capacitor 8) instead of this app's Capacitor 9 packages.
  resolve: { preserveSymlinks: true },
  build: {
    outDir: 'dist',
  },
  fmt: {
    singleQuote: true,
    sortImports: {
      enabled: true,
    },
  },
  lint: {
    options: { typeAware: true, typeCheck: true },
  },
});
