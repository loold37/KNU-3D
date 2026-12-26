// Where the files of public/ lie. The built page may stand under any address, also in a
// folder of a site: vite.config.js. Tools in Node read those files from the disk.
const root = globalThis.document ? new URL(import.meta.env.BASE_URL, document.baseURI).href : '/'
export const at = path => root + path
