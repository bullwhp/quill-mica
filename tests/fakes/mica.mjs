import { s } from './state.mjs'
const err = (m) => Object.assign(new Error(m), { code: 'external-service' })
const heads = (t) => [...t.matchAll(/^(#{1,6}) (.*)$/gm)].map((m, index) => ({ index, level: m[1].length, text: m[2], at: m.index }))
const doc = (id) => { const d = s.docs.get(id); if (!d) throw err('not found'); return d }
const once = (t, f) => { if (t.split(f).length !== 2) throw err('find must match exactly once') }
const tools = {
  searchDocs: ({ query, path, folder_id = path }) => ({ results: s.searchLag ? [] : [...s.docs].filter(([, d]) => d.content.includes(query) && (!folder_id || d.folder === folder_id)).map(([id, d]) => ({ file_id: id, name: d.name, path: 'F/' + d.name })) }),
  listFolders: ({ parent, depth }) => {
    const all = [{ id: 'f1', path: 'Clients' }, { id: 'f2', path: 'Clients/Acme' }, { id: 'f3', path: 'Clients/Acme/Notes' }]
    const p = parent && all.find((f) => f.id === parent || f.path === parent)
    if (parent && !p) throw err('not found')
    const base = p ? p.path.split('/').length : 0
    return { parent: p, folders: all.filter((f) => (!p || f.path.startsWith(p.path + '/')) && f.path.split('/').length <= base + depth + (p ? 0 : 1)) }
  },
  listDocs: ({ path, folder_id = path }) => ({ columns: ['file_id', 'name', 'size'], groups: [{ path: 'F', rows: [...s.docs].filter(([, d]) => d.folder === folder_id).map(([id, d]) => [id, d.name, 1]) }] }),
  getOutline: ({ file_id }) => ({ name: doc(file_id).name, headings: heads(doc(file_id).content) }),
  readDoc: ({ file_id }) => ({ name: doc(file_id).name, content: doc(file_id).content, url: 'https://stage/d/' + file_id, truncated: false }),
  createDoc: ({ path, folder_id = path, name, content }) => { const id = 'd' + (s.docs.size + 1); s.docs.set(id, { name: name + '.md', folder: folder_id, content }); return { file_id: id, url: 'https://stage/d/' + id } },
  editDoc: ({ file_id, edits, full_content, mode }) => {
    const d = doc(file_id)
    if (mode === 'suggest') { d.suggested = full_content; return {} }
    for (const e of edits) {
      if (e.op === 'append') d.content += e.text
      else if (e.op === 'insert') {
        const hs = heads(d.content), hit = hs.filter((h) => h.text === e.at.after)
        if (hit.length !== 1) throw err('ambiguous heading')
        const next = hs.find((h) => h.at > hit[0].at && h.level <= hit[0].level)
        const at = next ? next.at : d.content.length
        d.content = d.content.slice(0, at) + e.text + '\n' + d.content.slice(at)
      } else { once(d.content, e.find); d.content = d.content.replace(e.find, () => e.replace) }
    }
    return {}
  },
}
export const mica = Object.fromEntries(Object.entries(tools).map(([k, fn]) => [k, async (a) => {
  s.calls.push([k, a]); if (s.fail) throw s.fail
  const r = fn(a); return s.wrap ? { content: [{ type: 'text', text: JSON.stringify(r) }, { type: 'text', text: 'Mica: 80% used' }] } : r
}]))
