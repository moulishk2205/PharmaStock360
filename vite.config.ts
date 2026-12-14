import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self-contained index.html: opens with a double-click, works offline.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  // The CSS minifier folds font-stretch percentages into the font shorthand, which browsers reject, so every font is lost.
  build: { cssMinify: false, assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 4000 },
})
