// Writes standalone/*.ts: each action as one file, for Quill's customFunctions folder, which allows no relative imports.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../extension/${p}`, import.meta.url), 'utf8')
const outputs = { micaSaveMeeting: 'saveMeetingToMica', micaAppendToDoc: 'appendToMicaDoc' }
const libs = ['lib/hash.ts', 'lib/render.ts', 'lib/mica.ts', 'lib/quill.ts']

mkdirSync(new URL('../standalone/', import.meta.url), { recursive: true })
for (const [out, fn] of Object.entries(outputs)) {
  const imports = new Map()
  const strip = (src) =>
    src.replace(/^import (type )?\{([^}]*)\} from '([^']+)'\n/gm, (_, type, names, from) => {
      if (from.startsWith('.') || from === '@quill/ext/mica') return ''
      const set = imports.get(from) ?? imports.set(from, new Set()).get(from)
      for (const n of names.split(',').map((s) => s.trim()).filter(Boolean)) set.add(type && !n.startsWith('type ') ? `type ${n}` : n)
      return ''
    })

  let main = strip(read(`functions/${fn}.ts`))
  const header = /^\/\*\*[\s\S]*?\*\/\n/.exec(main)[0]
  main = main.slice(header.length)
  // Quill builds the form from the config type, so write it inline, with plain text fields in place of pickers.
  const body = /interface Config \{\n([\s\S]*?)\n\}\n/.exec(main)
  const inline = body[1]
    .replace('@label Mica folder', '@label Mica folder (path or id)')
    .replace('@label Mica doc', '@label Mica doc (path or id)')
    .replace(/: Mica(Folder|Doc)Id/g, ': string')
    .replace(/^/gm, '  ')
  main = main.replace(body[0], '').replace(/config: Config/, `config: {\n${inline}\n  }`)
  main = main.replace('export async function run(', `export default async function ${out}(`)

  const lib = libs.map((p) => strip(read(p)).replace(/^export /gm, '').trim()).join('\n\n')
  const head = header.replace(/@name (.*)/, '@name $1 (single file)').replace(' */', ' * @requires mica\n */')
  const lines = [...imports].map(([from, names]) => `import { ${[...names].sort().join(', ')} } from '${from}'`)
  writeFileSync(
    new URL(`../standalone/${out}.ts`, import.meta.url),
    `${head}// Built from quill-mica by scripts/build-standalone.mjs. Edit extension/ instead.\n${lines.join('\n')}\n\n${lib}\n\n${main.trim()}\n`,
  )
}
