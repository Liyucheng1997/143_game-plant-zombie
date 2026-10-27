import { defineConfig } from "vite";

export default defineConfig({
  build: {
    // Three.js changes rarely; a separate chunk keeps it cached between releases.
    rollupOptions: { output: { manualChunks: { three: ["three"] } } },
    chunkSizeWarningLimit: 700,
  },
});
