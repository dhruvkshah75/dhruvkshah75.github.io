// Several pages share one build: the current site at the root, and three
// design options under /options/, each with its own entry.
import { defineConfig } from "vite";
import { resolve } from "node:path";

const root = import.meta.dirname;

export default defineConfig({
  build: {
    // three.js on its own is about 640 kB minified, shared by every page
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      input: {
        main: resolve(root, "index.html"),
        options: resolve(root, "options/index.html"),
        seek: resolve(root, "options/seek/index.html"),
        plot: resolve(root, "options/plot/index.html"),
        mainline: resolve(root, "options/mainline/index.html"),
      },
    },
  },
});
