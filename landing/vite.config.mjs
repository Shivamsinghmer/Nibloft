import { searchMarkup } from './tools/search.mjs'
import { registrationStore } from './delivery.mjs'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { waitlist } from './waitlist.mjs'

let registration
export default defineConfig({
  server: {
    fs: {
      allow: ['.', resolve('../assets'), resolve('../src/three'), resolve('../src/services/articulation.ts')],
      deny: ['**/.env*', '**/*.sqlite*', '**/.git/**', '**/*.pem'],
    },
  },
  plugins: [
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
