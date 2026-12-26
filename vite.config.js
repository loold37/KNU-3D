import { defineConfig } from 'vite'

// VITE_SITE: the full address of the site, with a slash at its end. Only the picture
// that other sites show beside a link needs it.
process.env.VITE_SITE ??= ''
export default defineConfig({
  base: './',
  // The page cannot do without WebGL2, so what runs it knows all of this as well.
  // three and SunCalc ask that their licences go wherever they go.
  build: { target: 'es2023', chunkSizeWarningLimit: 2000, license: { fileName: 'licenses.txt' } },
})
