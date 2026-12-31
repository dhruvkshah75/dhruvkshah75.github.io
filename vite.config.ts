import { defineConfig, type Plugin } from 'vite'
import { page as builder } from './src/builder/page.ts'
import { page as robot } from './src/robot/page.ts'

/** The words are written into the HTML when the site is built, so it can be read without JavaScript. */
const content: Plugin = {
  name: 'content',
  transformIndexHtml: {
    order: 'pre',
    handler: (html, { path }) => html.replace('<!--content-->', () => (path.includes('builder') ? builder : robot)),
  },
}

/**
 * p5 fetches translations of its error messages from a public server whenever it loads. Visitors have no use for
 * them, so that one module is replaced by an empty one and the site asks nobody else for anything.
 */
const quietP5: Plugin = {
  name: 'quiet-p5',
  enforce: 'pre',
  resolveId: (id) => (/\/fes-[\w-]+\.js$/.test(id) ? '\0quiet-p5' : undefined),
  load: (id) =>
    id === '\0quiet-p5'
      ? 'const quiet = new Proxy(function () {}, { get: () => quiet, apply: () => quiet, construct: () => ({}) })\n' +
        'export { quiet as a, quiet as c, quiet as i, quiet as l, quiet as n, quiet as o, quiet as r, quiet as s, quiet as t, quiet as u }'
      : undefined,
}

export default defineConfig({
  // Relative URLs, so the build also works from a sub-path.
  base: './',
  plugins: [content, quietP5],
  optimizeDeps: { include: ['p5/core', 'p5/math'], rolldownOptions: { plugins: [quietP5] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: ['index.html', 'builder/index.html', 'robot/index.html'] },
  },
  // Not part of the site: tools, pictures and other working copies
  server: { watch: { ignored: ['**/.tools/**', '**/.claude/**'] } },
})
