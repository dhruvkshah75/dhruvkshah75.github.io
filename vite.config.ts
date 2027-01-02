import { defineConfig, type Plugin } from 'vite'
import { html as words } from './src/site/page.ts'

/** The words are written into the HTML when the site is built, so it can be read without JavaScript. */
const content: Plugin = {
  name: 'content',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace('<!--content-->', () => words),
  },
}

export default defineConfig({
  // Relative URLs, so the build also works from a sub-path.
  base: './',
  plugins: [content],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
  // Not part of the site: tools, pictures and other working copies
  server: { watch: { ignored: ['**/.tools/**', '**/.claude/**'] } },
})
