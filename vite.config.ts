/// <reference types="vitest/config" />
import path from 'node:path'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Social previews need absolute URLs: `__SITE_URL__` in index.html ← VITE_SITE_URL. */
function siteUrl(url: string): Plugin {
  return {
    name: 'site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', url.replace(/\/$/, '')),
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    // Must come before the React plugin: generates src/routeTree.gen.ts from src/routes
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    siteUrl(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL ?? ''),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks. Mock-only deps (msw, faker) are left alone so they stay
        // inside the lazily imported mocks chunk and never load when VITE_USE_MOCKS=false.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
          if (id.includes('@tanstack')) return 'tanstack'
          if (id.includes('@radix-ui')) return 'radix'
          return undefined
        },
      },
    },
  },
}))
