// Bundles the extension for Node with in-memory stand-ins for Quill's modules.
import { build } from 'esbuild'
const fake = (f) => new URL(`./fakes/${f}`, import.meta.url).pathname
await build({
  entryPoints: { all: new URL('./entry.ts', import.meta.url).pathname },
  outdir: '.build', outExtension: { '.js': '.mjs' }, bundle: true, format: 'esm', platform: 'node',
  alias: {
    '@quill/sdk/errors': fake('errors.mjs'), '@quill/sdk': fake('sdk.mjs'),
    '@quill/lib/notes': fake('notes.mjs'), '@quill/mcp/mica': fake('mica.mjs'),
  },
})
