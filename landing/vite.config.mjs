import { searchMarkup } from './tools/search.mjs'
import { guidePlugin } from './tools/guides.mjs'
import { registrationStore } from './delivery.mjs'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { waitlist } from './waitlist.mjs'

let registration
export default defineConfig({
  // The shared renderer is standalone TypeScript. Supplying raw JSON prevents
  // Vite from resolving the mobile app's Expo config in a web-only install.
  esbuild: { tsconfigRaw: JSON.stringify({ compilerOptions: { target: 'ES2022' } }) },
  server: {
    fs: {
      allow: [
        '.',
        resolve('../assets'),
        resolve('../src/three'),
        resolve('../src/data/preview-prices.json'),
        resolve('../src/data/reactionLines.ts'),
        resolve('../src/services/marketFlags.ts'),
        resolve('../src/services/articulation.ts'),
      ],
      deny: ['**/.env*', '**/*.sqlite*', '**/.git/**', '**/*.pem'],
    },
  },
  plugins: [
    guidePlugin(),
    { name: 'nibloft-search', transformIndexHtml: { order: 'pre', handler: searchMarkup } },
    {
      name: 'nibloft-registration',
      configureServer(server) {
        registration = waitlist(registrationStore(server.config.root))
        server.middlewares.use(registration.handle)
      },
      closeBundle() {
        registration?.close()
        registration = undefined
      },
    },
  ],
})
