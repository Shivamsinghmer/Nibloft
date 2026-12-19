import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  publicDir: false,
  esbuild: { tsconfigRaw: JSON.stringify({ compilerOptions: { target: 'ES2022' } }) },
  build: {
    outDir: 'dist/mascots',
    assetsInlineLimit: 0,
    rollupOptions: { input: 'src/mascots/index.js', output: { entryFileNames: 'mascots.js' } },
  },
})
