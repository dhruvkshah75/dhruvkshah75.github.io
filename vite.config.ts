import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { page as pipe } from './src/pipe/page.ts'
import { page as space } from './src/space/page.ts'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const pages: Record<string, string> = { '/space/index.html': space, '/pipe/index.html': pipe }

export default defineConfig({
  // Relative URLs, so the build also works from a GitHub Pages sub-path.
  base: './',
  plugins: [
    {
      // The content is written into the HTML, so it can be read without JavaScript.
      name: 'content',
      transformIndexHtml: { order: 'pre', handler: (html, { path }) => html.replace('<!--content-->', () => pages[path] ?? '') },
    },
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: [at('./index.html'), at('./space/index.html'), at('./pipe/index.html')] },
  },
})
