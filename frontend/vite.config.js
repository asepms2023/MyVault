// =========================
// KONFIGURASI VITE (FRONTEND simpanaa)
// =========================
import { readdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// =========================
// BROWSER HP LAMA (sama seperti wedding-invitation)
// Chrome < 99, Safari < 15.4, dan Samsung Internet < 18 mengabaikan isi @layer, sehingga semua gaya hilang.
// Plugin ini membuka bungkus @layer pada CSS hasil build. Urutan aturannya tetap sama.
// =========================
function unwrapCssLayers(pCss) {
  let sOut = pCss.replace(/@layer\s+[\w-]+(\s*,\s*[\w-]+)*\s*;/g, '')
  let nAt
  while ((nAt = sOut.search(/@layer\s+[\w-]+\s*\{/)) !== -1) {
    const nOpen = sOut.indexOf('{', nAt)
    let nDepth = 1
    let i = nOpen + 1
    for (; i < sOut.length && nDepth; i += 1) {
      if (sOut[i] === '{') nDepth += 1
      else if (sOut[i] === '}') nDepth -= 1
    }
    sOut = sOut.slice(0, nAt) + sOut.slice(nOpen + 1, i - 1) + sOut.slice(i)
  }
  return sOut
}

const vLegacyCss = {
  name: 'myvault-legacy-css',
  apply: 'build',
  generateBundle(_, vBundle) {
    for (const vFile of Object.values(vBundle)) {
      if (vFile.type === 'asset' && vFile.fileName.endsWith('.css')) vFile.source = unwrapCssLayers(String(vFile.source))
    }
  },
}

// =========================
// PEMBACA PDF: file pembantu (wasm) untuk PDF hasil scan, diambil dari node_modules/pdfjs-dist
// =========================
const sWASM = fileURLToPath(new URL('./node_modules/pdfjs-dist/wasm/', import.meta.url))

const vPdfWasm = {
  name: 'myvault-pdf-wasm',
  configureServer(vServer) {
    vServer.middlewares.use('/pdfjs/', (vReq, vRes, fnNext) => {
      const sName = basename(vReq.url.split('?')[0])
      if (!readdirSync(sWASM).includes(sName)) return fnNext()
      vRes.setHeader('Content-Type', sName.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
      return vRes.end(readFileSync(sWASM + sName))
    })
  },
  generateBundle() {
    for (const sName of readdirSync(sWASM)) {
      if (/^(jbig2|openjpeg|qcms).*\.(wasm|js)$/.test(sName)) this.emitFile({ type: 'asset', fileName: `pdfjs/${sName}`, source: readFileSync(sWASM + sName) })
    }
  },
}

const aBROWSERS = ['chrome87', 'edge88', 'firefox78', 'safari14']

export default defineConfig({
  build: { target: aBROWSERS, cssTarget: aBROWSERS },

  plugins: [
    react(),
    tailwindcss(),
    vLegacyCss,
    vPdfWasm,

    // =========================
    // PWA: bisa dipasang di Home Screen iPhone & Android
    // =========================
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'theme.js'],
      manifest: {
        name: 'simpanaa',
        short_name: 'simpanaa',
        description: 'Brankas dokumen & garansi',
        lang: 'id',
        id: '/',
        theme_color: '#FFFFFF',
        background_color: '#0F172A',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'pwa-monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
        ],
      },
      workbox: {
        // Hanya kerangka aplikasi yang di-cache. Request /api selalu langsung ke server.
        navigateFallbackDenylist: [/^\/api/],
        // Pembaca PDF, Word, dan Excel cukup besar: diambil saat pertama kali dipakai, bukan saat aplikasi dipasang
        globIgnores: ['**/pdf*', '**/*View-*', 'pdfjs/**'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],

  // =========================
  // DEV SERVER & PREVIEW: port 5190; /api diteruskan ke backend lokal (port 8030)
  // =========================
  preview: { port: 5190, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:8030', changeOrigin: true } } },

  server: {
    port: 5190,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:8030', changeOrigin: true } },
  },
})
