import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Builds the Privy/Solana wallet island into a single static IIFE bundle that the
// vanilla game loads as a plain <script>. React & Privy are bundled in (no externals).
export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    lib: {
      entry: 'wallet/main.jsx',
      name: 'ForageriaWallet',
      formats: ['iife'],
      fileName: () => 'wallet.bundle.js',
    },
    outDir: 'public/js',
    emptyOutDir: false,
    minify: true,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
