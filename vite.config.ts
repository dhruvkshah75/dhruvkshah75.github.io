import { defineConfig } from 'vite'
import { renderBar, renderFooter, renderPage } from './src/content/render.ts'

export default defineConfig({
  plugins: [
    {
      name: 'portfolio-page',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html.replace('<!--BAR-->', renderBar()).replace('<!--PAGE-->', renderPage()).replace('<!--FOOTER-->', renderFooter()),
      },
    },
  ],
  server: { port: 5173 },
  preview: { port: 4173 },
  build: { target: 'es2022', cssMinify: 'lightningcss', chunkSizeWarningLimit: 800 },
})
