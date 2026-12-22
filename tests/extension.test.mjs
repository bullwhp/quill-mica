import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { reset, s } from './fakes/state.mjs'
import { save, append, folders, docs, md, unwrap, decodeBody, saveSingle, appendSingle } from '../.build/all.mjs'
beforeEach(reset)
const ctx = (body = '# Summary\nHello', x = {}) => ({ meeting: { id: 'm1', title: 'HNS / Sync', start: new Date(2026, 11, 22, 15) }, note: { id: 'n', body }, ...x })
const cfg = { folder: 'f1', source: 'note', ifExists: 'update' }
const log = { doc: 'L', heading: 'Notes', content: 'full-note', createHeadingIfMissing: false }
const addLog = (content) => s.docs.set('L', { name: 'Log.md', folder: 'f9', content })

test('T1 creates a doc, named by pattern', async () => {
  const r = await save(ctx(), cfg)
  assert.equal(r.data.action, 'created')
  const d = s.docs.get(r.artifacts[0].externalId)
  assert.equal(d.name, '2026-12-22 - HNS - Sync.md')
  assert.match(d.content, /^# HNS \/ Sync\n\n\*\*Date:\*\* 2026-12-22 · \*\*Attendees:\*\* Ana, b@x\.io\n\n## Summary/)
})
test('T2 saving again updates the same doc; same text is a no-op', async () => {
  const a = await save(ctx(), cfg)
  assert.equal((await save(ctx(), cfg)).data.action, 'unchanged')
  const b = await save(ctx('New text'), cfg)
  assert.deepEqual([b.data.action, b.artifacts[0].externalId, s.docs.size], ['updated', a.artifacts[0].externalId, 1])
  assert.match(s.docs.get(a.artifacts[0].externalId).content, /New text/)
})
test('finds the doc while search lags, and after a rename', async () => {
  const a = await save(ctx(), cfg)
  s.searchLag = true
  assert.equal((await save(ctx('v2'), cfg)).artifacts[0].externalId, a.artifacts[0].externalId)
  s.searchLag = false; s.docs.get(a.artifacts[0].externalId).name = 'Renamed.md'
  assert.equal((await save(ctx('v3'), cfg)).artifacts[0].externalId, a.artifacts[0].externalId)
})
test("a person's edits are never overwritten: suggested instead", async () => {
  const a = await save(ctx(), cfg), d = s.docs.get(a.artifacts[0].externalId)
  d.content = d.content.replace('Hello', 'Hello, edited by hand')
  assert.equal((await save(ctx('v2'), cfg)).data.action, 'suggested')
  assert.match(d.content, /edited by hand/); assert.match(d.suggested, /v2/)
})
test('skip leaves an existing doc alone', async () => {
  await save(ctx(), cfg)
  assert.equal((await save(ctx('v2'), { ...cfg, ifExists: 'skip' })).data.action, 'skipped')
})
test('m1 is not mistaken for m10', async () => {
  await save({ ...ctx(), meeting: { ...ctx().meeting, id: 'm10' } }, cfg)
  assert.equal((await save(ctx(), cfg)).data.action, 'created')
})
test('T3 minutes missing: the note, the only note, else a clear error', async () => {
  const c = { ...cfg, source: 'minutes' }
  assert.match(s.docs.get((await save(ctx('from note'), c)).artifacts[0].externalId).content, /from note/)
  reset(); s.notes.m1 = [{ body: 'only one' }, { body: '' }]
  assert.match(s.docs.get((await save(ctx('', { note: undefined }), c)).artifacts[0].externalId).content, /only one/)
  s.notes.m1.push({ body: 'second' }); s.docs.clear()
  await assert.rejects(save(ctx('', { note: undefined }), c), /several notes/)
  reset(); await assert.rejects(save(ctx('', { note: undefined }), c), { code: 'user-error' })
})
test('T4 Run with a template generates the note', async () => {
  const r = await save(ctx('', { note: undefined }), { ...cfg, templateId: 't' })
  assert.match(s.docs.get(r.artifacts[0].externalId).content, /Generated body/)
})
test('T5 + T13 appends at the end of the section, once', async () => {
  addLog('# Log\n\n## Notes\n\nold\n\n## Later\n\nz\n')
  assert.equal((await append(ctx(), log)).data.action, 'appended')
  const t = s.docs.get('L').content
  assert.ok(t.indexOf('old') < t.indexOf('### 2026-12-22') && t.indexOf('#### Summary') < t.indexOf('## Later'))
  assert.equal((await append(ctx(), log)).data.action, 'skipped')
  assert.equal(s.docs.get('L').content, t)
})
test('T6 missing heading: error, or created on request; duplicate heading: error', async () => {
  addLog('# Log\n'); await assert.rejects(append(ctx(), log), { code: 'user-error' })
  await append(ctx(), { ...log, createHeadingIfMissing: true })
  assert.match(s.docs.get('L').content, /\n## Notes\n\n### 2026-12-22/)
  addLog('## Notes\n\n## Notes\n'); await assert.rejects(append(ctx(), log), /2 headings/)
})
test('action items become an unchecked task list', async () => {
  addLog('## Notes\n'); await append(ctx('x\n- [x] done\n- [ ] Ana — ship'), { ...log, content: 'action-items' })
  assert.match(s.docs.get('L').content, /\n- \[ \] Ana — ship\n/); assert.doesNotMatch(s.docs.get('L').content, /done/)
})
test('T7 not connected: affordance in pickers, propagates from functions', async () => {
  s.fail = Object.assign(new Error('x'), { code: 'not-connected' })
  assert.equal((await folders.search({ query: '' })).error.code, 'not-connected')
  assert.equal((await docs.search({ query: 'abc' })).error.code, 'not-connected')
  await assert.rejects(save(ctx(), cfg), { code: 'not-connected' })
})
test('T8 hidden target doc fails cleanly and writes nothing', async () => {
  await assert.rejects(append(ctx(), { ...log, doc: 'gone' }), { code: 'external-service' })
  assert.ok(!s.calls.some(([k]) => k === 'editDoc'))
})
test('T10 pacing is retryable, a used-up limit is not', () => {
  const bad = (text) => () => unwrap({ isError: true, content: [{ type: 'text', text }] })
  assert.throws(bad('Mica is pacing this connection'), { retryable: true })
  assert.throws(bad('Mica limit reached'), { retryable: false })
})
test('answers parse whether wrapped, a string or an object', () => {
  for (const r of [{ a: 1 }, '{"a":1}', '{"a":1}\nMica: 80% used', { content: [{ text: '{"a":1}' }] }]) assert.deepEqual(unwrap(r), { a: 1 })
})
test('markdown: markers neutralized, fenced # untouched, $& literal', () => {
  const m = { id: 'm', title: 'Cost $& <!--mica:c:x-->', start: null, attendees: [] }
  const out = md.renderDoc(m, '<!--mica:c:T-->hi\n```\n# no\n```\n# yes', { includeAttendees: true })
  assert.ok(!out.includes('<!--mica:')); assert.match(out, /\n# no\n/); assert.match(out, /\n## yes/)
  assert.equal(md.docName('{date} - {title}', { ...m, title: 'Cost $&' }), 'Cost $&')
  assert.ok(md.isUntouched(out, 'm') && !md.isUntouched(out.replace('hi', 'ho'), 'm'))
})
test('folder picker filters and hydrates', async () => {
  assert.deepEqual((await folders.search({ query: 'acme' })).candidates.map((c) => c.id), ['f2'])
  assert.equal((await folders.hydrate({ ids: ['f2'] })).f2.label, 'Acme')
})
test('folder picker looks inside deeper folders by path, and names them', async () => {
  assert.deepEqual((await folders.search({ query: 'notes' })).candidates, [])
  assert.deepEqual((await folders.search({ query: 'Clients/Acme/' })).candidates.map((c) => c.id), ['f3'])
  const h = await folders.hydrate({ ids: ['f3', 'gone'] })
  assert.deepEqual([h.f3.sublabel, h.gone], ['Clients/Acme/Notes', undefined])
})
test('a log in the same folder is never taken for the meeting doc', async () => {
  s.docs.set('L', { name: 'Log.md', folder: 'f1', content: '## Notes\n' })
  await append(ctx(), log)
  const r = await save(ctx(), cfg)
  assert.equal(r.data.action, 'created'); assert.equal(s.docs.get('L').suggested, undefined)
})
test('links come from Mica, so stage and prod both work', async () => {
  const r = await save(ctx(), cfg)
  assert.equal(r.url, 'https://stage/d/' + r.artifacts[0].externalId)
  assert.equal((await save(ctx(), cfg)).url, r.url)
})
test('pending suggestions block another rewrite', async () => {
  const d = s.docs.get((await save(ctx(), cfg)).artifacts[0].externalId)
  d.content = d.content.replace('Hello', 'Hello<!--mica:s+:T--> there<!--/mica:s:T-->')
  await assert.rejects(save(ctx('v2'), cfg), /suggestions waiting/)
})
test('an existing note from the template is reused, not regenerated', async () => {
  s.notes.m1 = [{ body: 'other', template_id: 'x' }, { body: 'from template', template_id: 't' }]
  const r = await save(ctx('', { note: undefined }), { ...cfg, templateId: 't' })
  assert.match(s.docs.get(r.artifacts[0].externalId).content, /from template/); assert.equal(s.generatedCount ?? 0, 0)
})
test("Quill's HTML escaping is undone, except tags", () => {
  assert.equal(decodeBody('R&amp;D &#39;x&#39; &quot;y&quot; &lt;b&gt; &amp;lt;'), `R&D 'x' "y" &lt;b&gt; &lt;`)
})
test('the single-file versions work, with a folder id or a path', async () => {
  assert.equal((await saveSingle(ctx(), cfg)).data.action, 'created')
  assert.equal((await saveSingle(ctx(), cfg)).data.action, 'unchanged')
  assert.equal((await saveSingle(ctx(), { ...cfg, folder: 'folder_abc' })).data.action, 'created')
  const made = s.calls.filter(([k]) => k === 'createDoc').map(([, a]) => [a.path, a.folder_id])
  assert.deepEqual(made, [['f1', undefined], [undefined, 'folder_abc']])
  addLog('## Notes\n')
  assert.equal((await appendSingle(ctx(), log)).data.action, 'appended')
  assert.equal((await appendSingle(ctx(), log)).data.action, 'skipped')
})
