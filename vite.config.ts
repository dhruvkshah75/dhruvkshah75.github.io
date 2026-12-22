import { defineConfig } from 'vite'
import { page } from './src/space/page.ts'

export default defineConfig({
  // Relative URLs, so the build also works from a GitHub Pages sub-path.
  base: './',
  plugins: [
    {
      // The content is written into the HTML, so it can be read without JavaScript.
      name: 'content',
      transformIndexHtml: { order: 'pre', handler: (html) => html.replace('<!--content-->', () => page) },
    },
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Not part of the site: tools, pictures and other working copies
  server: { watch: { ignored: ['**/.tools/**', '**/.claude/**'] } },
})
