import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'electron-vite'

const entry = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

export default defineConfig({
  main: {
    build: {
      outDir: 'out/main',
      rollupOptions: {
        input: { index: entry('./electron/main.ts') },
        // Pi 必须从 node_modules 外部加载（含原生/动态资源），不能打进 bundle
        external: ['electron', /^node:/, '@earendil-works/pi-coding-agent'],
      },
    },
  },
  preload: {
    build: {
      outDir: 'out/preload',
      rollupOptions: {
        input: { index: entry('./electron/preload.ts') },
        external: ['electron', /^node:/],
        output: {
          format: 'es',
          entryFileNames: '[name].mjs',
        },
      },
    },
  },
  renderer: {
    root: entry('./src'),
    build: {
      outDir: entry('./out/renderer'),
      rollupOptions: {
        input: { index: entry('./src/index.html') },
      },
    },
    plugins: [vue()],
  },
})
