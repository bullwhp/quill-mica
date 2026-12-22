/**
 * @quill
 * @name Save meeting to Mica (single file)
 * @description Saves a meeting's note or minutes as a doc in a Mica folder. Never overwrites edits made in Mica.
 * @requires mica
 */
// Built from quill-mica by scripts/build-standalone.mjs. Edit extension/ instead.
import { meetings, minutes, notes, type ExtensionRunResult, type Meeting, type Minutes, type Note, type TemplateId } from '@quill/sdk'
import { ExternalServiceError, UserError, ValidationError } from '@quill/sdk/errors'
import { mica } from '@quill/mcp/mica'

/** FNV-1a over UTF-16 units, as 8 hex digits. Detects edits; not a security hash. */
function fingerprint(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** Pure markdown rendering. No I/O and no SDK imports, so it is fully unit-tested. */

interface MeetingFacts {
  id: string
  title: string
  /** Null when Quill gives no start time. */
  start: Date | null
  attendees: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** One line of plain text: safe as a heading or a doc name. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function docName(pattern: string, m: MeetingFacts): string {
  // A function replacement, so "$&" in a meeting title stays literal.
  const name = pattern
    .replace(/\{date\}/g, () => (m.start ? isoDate(m.start) : ''))
    .replace(/\{title\}/g, () => oneLine(m.title) || 'Untitled meeting')
  const clean = oneLine(name.replace(/\//g, '-')).replace(/^[\s-]+|[\s-]+$/g, '')
  return (clean || 'Untitled meeting').slice(0, 180).trim()
}

const meetingKey = (id: string) => `quill-meeting:${id}`

/** Whether `text` holds this meeting's key, and not merely one that starts with it. */
function hasMeetingKey(text: string, id: string): boolean {
  const key = meetingKey(id)
  for (let at = text.indexOf(key); at !== -1; at = text.indexOf(key, at + 1)) {
    if (!/[A-Za-z0-9_-]/.test(text.charAt(at + key.length))) return true
  }
  return false
}

/** Whether the doc IS this meeting's saved doc. A log that merely holds an appended block of it is not. */
function isMeetingDoc(doc: string, id: string): boolean {
  return doc.split('\n').some((l) => l.startsWith(`Saved from Quill · ${meetingKey(id)} · `))
}

/** Mica owns `<!--mica:...-->` markers: text from a meeting must never contain one. */
function neutralizeMarkers(md: string): string {
  return md.replace(/<!--(\s*\/?mica:)/gi, '&lt;!--$1')
}

/** Shift headings so the shallowest sits at `top`. Fenced code is left alone. */
function nestHeadings(md: string, top: number): string {
  const lines = md.split('\n')
  const headingAt: number[] = []
  let fence = ''
  lines.forEach((line, i) => {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (mark) {
      if (!fence) fence = mark[1]
      else if (mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = ''
      return
    }
    if (!fence && /^ {0,3}#{1,6}(\s|$)/.test(line)) headingAt.push(i)
  })
  if (!headingAt.length) return md
  const level = (i: number) => lines[i].trim().match(/^#+/)![0].length
  const shift = top - Math.min(...headingAt.map(level))
  for (const i of headingAt) {
    const n = Math.max(1, Math.min(6, level(i) + shift))
    lines[i] = '#'.repeat(n) + lines[i].trim().replace(/^#+/, '')
  }
  return lines.join('\n')
}

function cleanBody(body: string, top: number): string {
  return nestHeadings(neutralizeMarkers(body.replace(/\r\n?/g, '\n')).trim(), top)
}

function renderDoc(m: MeetingFacts, body: string, opts: { includeAttendees: boolean }): string {
  const parts = [`# ${oneLine(m.title) || 'Untitled meeting'}`]
  const facts: string[] = []
  if (m.start) facts.push(`**Date:** ${isoDate(m.start)}`)
  if (opts.includeAttendees && m.attendees.length) {
    facts.push(`**Attendees:** ${m.attendees.map(oneLine).join(', ')}`)
  }
  if (facts.length) parts.push(facts.join(' · '))
  parts.push(cleanBody(body, 2))
  const text = neutralizeMarkers(parts.join('\n\n'))
  return `${text}\n\n---\n\nSaved from Quill · ${meetingKey(m.id)} · rev:${revOf(text)}\n`
}

const revOf = (text: string) => fingerprint(text.replace(/\s+/g, ' ').trim())

/** True only if the doc is exactly what this extension last wrote (whitespace aside). */
function isUntouched(doc: string, id: string): boolean {
  const m = /^([\s\S]*)\n---\s*\n+Saved from Quill · quill-meeting:(\S+) · rev:([0-9a-f]{8})\s*$/.exec(doc)
  return !!m && m[2] === id && revOf(m[1]) === m[3]
}

function renderBlock(m: MeetingFacts, body: string, headingLevel: number): string {
  const level = Math.min(6, headingLevel + 1)
  const title = [m.start ? isoDate(m.start) : '', oneLine(m.title) || 'Untitled meeting'].filter(Boolean).join(' — ')
  const text = neutralizeMarkers(`${'#'.repeat(level)} ${title}`)
  return `${text}\n\n${cleanBody(body, Math.min(6, level + 1))}\n\nFrom Quill · ${meetingKey(m.id)}\n`
}

interface Heading {
  index: number
  level: number
  text: string
}

function matchHeadings(headings: Heading[], wanted: string): Heading[] {
  const norm = (s: string) => oneLine(s.replace(/^\s*#+\s*/, '')).toLowerCase()
  return headings.filter((h) => norm(h.text) === norm(wanted))
}

/** Every Mica call goes through here. */

type Json = Record<string, unknown>
type Tool = (params: Json, options?: { signal?: AbortSignal }) => Promise<unknown>
type Tools = Record<'searchDocs' | 'listFolders' | 'listDocs' | 'getOutline' | 'readDoc' | 'createDoc' | 'editDoc', Tool>

/** Quill's generated types leave out the `signal` option every method takes, so the tools are typed here. */
const tools = () => mica as unknown as Tools

class MicaError extends ExternalServiceError {
  constructor(message: string, retryable = false) {
    super(message, { tags: { service: 'mica' }, retryable })
  }
}

function toMicaError(text: string): MicaError {
  if (/Mica is pacing/i.test(text)) return new MicaError('Mica is busy. Try again in a minute.', true)
  if (/Mica limit reached/i.test(text)) return new MicaError('Your Mica usage limit is reached. Try again after it resets.')
  return new MicaError(`Mica: ${text.slice(0, 300)}`)
}

/** Mica answers with JSON in a text block and declares no output schema, so accept each form a host may hand over. */
function unwrap(raw: unknown): Json {
  if (typeof raw === 'string') {
    try {
      return unwrap(JSON.parse(raw))
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err
      // Mica's JSON is one line. A usage warning may follow it, and the call still worked.
      const cut = raw.indexOf('\n')
      if (raw.startsWith('{') && cut > 0) return unwrap(raw.slice(0, cut))
      throw toMicaError(raw)
    }
  }
  if (!raw || typeof raw !== 'object') throw new MicaError('Mica gave an empty answer.')
  const obj = raw as Json
  const blocks = Array.isArray(raw) ? raw : Array.isArray(obj.content) ? obj.content : null
  if (blocks) {
    const text = String((blocks[0] as Json | undefined)?.text ?? '')
    // Later blocks are advice (usage warnings), never the answer.
    if (obj.isError === true || obj.is_error === true) throw toMicaError(text)
    return unwrap(text)
  }
  return obj
}

async function call(run: () => Promise<unknown>): Promise<Json> {
  let raw: unknown
  try {
    raw = await run()
  } catch (err) {
    const e = err as { code?: string; message?: string }
    if (e.code === 'external-service') throw toMicaError(e.message ?? 'request failed')
    throw err
  }
  return unwrap(raw)
}

const rows = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : [])
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** A folder may be given as an id or as a path ("Client - Tech/Vox"). */
const place = (folder: string): Json => (folder.startsWith('folder_') ? { folder_id: folder } : { path: folder })

interface DocRef {
  id: string
  name: string
  path: string
}

async function searchDocs(query: string, folder?: string, signal?: AbortSignal): Promise<DocRef[]> {
  const args: Json = { query, limit: 25, snippets: false, ...(folder ? place(folder) : {}) }
  const r = await call(() => tools().searchDocs(args, { signal }))
  return rows(r.results).map((d) => ({ id: str(d.file_id), name: str(d.name), path: str(d.path) }))
}

interface FolderRef {
  id: string
  path: string
}

/** Connected folders and their direct subfolders, or the subfolders of `parent` (an id or a path). */
async function listFolders(parent?: string, signal?: AbortSignal): Promise<FolderRef[]> {
  const args: Json = { depth: 1, limit: 500 }
  if (parent) args.parent = parent
  const r = await call(() => tools().listFolders(args, { signal }))
  return rows(r.folders).map((f) => ({ id: str(f.id), path: str(f.path) }))
}

async function folderPath(id: string, signal?: AbortSignal): Promise<string> {
  const r = await call(() => tools().listFolders({ parent: id, depth: 0 }, { signal }))
  return str((r.parent as Json | undefined)?.path)
}

/** Docs directly in a folder, newest first. Mica's table view: `columns` plus `groups[].rows`. */
async function listFolderDocs(folder: string): Promise<DocRef[]> {
  const r = await call(() => tools().listDocs({ ...place(folder), sort: 'modified_desc', limit: 100 }))
  const columns = Array.isArray(r.columns) ? (r.columns as string[]) : []
  const idAt = columns.indexOf('file_id')
  const nameAt = columns.indexOf('name')
  if (idAt < 0 || nameAt < 0) return []
  return rows(r.groups).flatMap((g) =>
    (Array.isArray(g.rows) ? (g.rows as unknown[][]) : []).map((row) => ({
      id: str(row[idAt]),
      name: str(row[nameAt]),
      path: str(g.path),
    })),
  )
}

async function outline(docId: string, signal?: AbortSignal): Promise<{ name: string; url: string; headings: Heading[] }> {
  const r = await call(() => tools().getOutline({ file_id: docId }, { signal }))
  return {
    name: str(r.name),
    url: str(r.url),
    headings: rows(r.headings).map((h) => ({ index: Number(h.index), level: Number(h.level), text: str(h.text) })),
  }
}

/** The whole document. A partial read throws, so nothing is ever rewritten from half a doc. */
async function readAll(docId: string): Promise<{ content: string; name: string; url: string }> {
  const r = await call(() => tools().readDoc({ file_id: docId, max_chars: 1_000_000 }))
  if (typeof r.content !== 'string') throw new MicaError('Mica returned no text for that doc.')
  if (r.truncated === true) throw new MicaError('That Mica doc is too long to update safely.')
  return { content: r.content, name: str(r.name).replace(/\.md$/i, ''), url: str(r.url) }
}

async function createDoc(folder: string, name: string, content: string): Promise<{ id: string; url: string }> {
  // A meeting note may repeat itself: keep it as it is rather than have the save refused.
  const r = await call(() => tools().createDoc({ ...place(folder), name, content, allow_repeated_content: true }))
  const id = str(r.file_id)
  if (!id) throw new MicaError('Mica did not confirm the new doc.')
  return { id, url: str(r.url) }
}

/** Swap `before` for `after`. Mica refuses it if the doc changed since it was read. */
async function replaceIfUnchanged(docId: string, before: string, after: string): Promise<void> {
  await call(() =>
    tools().editDoc({ file_id: docId, edits: [{ find: before, replace: after }], allow_repeated_content: true }),
  )
}

async function suggestRewrite(docId: string, after: string): Promise<void> {
  await call(() =>
    tools().editDoc({
      file_id: docId,
      full_content: after,
      mode: 'suggest',
      body: 'Updated meeting note from Quill',
      allow_repeated_content: true,
    }),
  )
}

async function insertAfterSection(docId: string, headingText: string, text: string): Promise<void> {
  // By heading text, not index: Mica refuses it if the heading moved or was duplicated since the read.
  await call(() =>
    tools().editDoc({
      file_id: docId,
      edits: [{ op: 'insert', text, at: { after: headingText } }],
      allow_repeated_content: true,
    }),
  )
}

async function appendText(docId: string, text: string): Promise<void> {
  await call(() => tools().editDoc({ file_id: docId, edits: [{ op: 'append', text }], allow_repeated_content: true }))
}

/** Reads a meeting's facts and text from Quill. */

interface Ctx {
  meeting: Meeting
  note?: Note
  minutes?: Minutes
}

async function meetingFacts(meeting: Meeting, withAttendees: boolean): Promise<MeetingFacts> {
  const start = meeting.start ? new Date(meeting.start) : null
  const people = withAttendees ? await meetings.attendees({ meetingId: meeting.id }) : []
  return {
    id: meeting.id,
    title: meeting.title ?? '',
    start: start && !Number.isNaN(start.getTime()) ? start : null,
    attendees: people.map((p) => p.displayName || p.email).filter(Boolean),
  }
}

/**
 * Quill stores bodies HTML-escaped. Undo that for Mica, but leave `&lt;` and `&gt;` alone: meeting text is
 * untrusted, and must not turn into live tags or Mica markers.
 */
function decodeBody(body: string): string {
  return body
    .replace(/&quot;/g, '"')
    .replace(/&(?:#39|#x27|apos);/gi, "'")
    .replace(/&(?:nbsp|#160);/g, ' ')
    .replace(/&amp;/g, '&')
}

const filled = (s: string | null | undefined): string => (s && s.trim() ? s : '')

async function fetchMinutes(meetingId: string): Promise<string> {
  try {
    return filled((await minutes.get({ meetingId })).body)
  } catch (err) {
    if ((err as { code?: string }).code === 'not-found') return ''
    throw err
  }
}

/** With no note in hand: this template's note, made if needed, or the meeting's only note. */
async function findNote(meetingId: string, templateId?: string): Promise<string> {
  const all = (await notes.list({ meetingId })).filter((n) => filled(n.body))
  if (templateId) {
    const made = all.find((n) => n.template_id === templateId)
    return filled((made ?? (await notes.generate({ templateId, meetingId }))).body)
  }
  // Notes carry no timestamp, so "the latest" can't be known: ask rather than guess.
  if (all.length > 1) throw new UserError('This meeting has several notes. Run this from the note you want, or choose a template.')
  return filled(all[0]?.body)
}

/** The meeting's text: what the trigger handed over, else fetched, else a clear error. */
async function meetingBody(ctx: Ctx, source: 'note' | 'minutes', templateId?: string): Promise<string> {
  const id = ctx.meeting.id
  let body = source === 'minutes' ? filled(ctx.minutes?.body) || (await fetchMinutes(id)) : ''
  body = body || filled(ctx.note?.body) || (await findNote(id, templateId))
  if (!body) throw new UserError('This meeting has no note or minutes to save yet.')
  return decodeBody(body)
}

const NAME_PATTERN = '{date} - {title}'

const LABELS = {
  created: 'Saved to Mica',
  updated: 'Updated in Mica',
  suggested: 'Suggested changes in Mica',
  unchanged: 'Already up to date in Mica',
  skipped: 'Already in Mica',
}

const MAX_CANDIDATES = 5

/** This meeting's doc in the folder. A name match covers a doc too new for search; search covers a renamed one. */
async function findExisting(folder: string, name: string, meetingId: string) {
  const [listed, found] = await Promise.all([listFolderDocs(folder), searchDocs(meetingKey(meetingId), folder)])
  const bare = (s: string) => s.replace(/\.md$/i, '')
  const ids = [...listed.filter((d: DocRef) => bare(d.name) === name), ...found].map((d: DocRef) => d.id).filter(Boolean)
  for (const id of [...new Set(ids)].slice(0, MAX_CANDIDATES)) {
    let doc: { content: string; url: string }
    try {
      doc = await readAll(id)
    } catch (err) {
      // A search hit may be a PDF or a doc hidden from AI: not ours, so look at the next one.
      if ((err as { code?: string; retryable?: boolean }).code === 'external-service' && !(err as { retryable?: boolean }).retryable) continue
      throw err
    }
    if (isMeetingDoc(doc.content, meetingId)) return { id, ...doc }
  }
  return null
}

export default async function micaSaveMeeting(
  ctx: { meeting: Meeting; note?: Note; minutes?: Minutes },
  config: {
    /** @label Mica folder (path or id) */
    folder: string
    /** @label Save */
    source: 'note' | 'minutes'
    /** @label Note template (when run without a note) */
    templateId?: TemplateId
    /** @label If already saved */
    ifExists: 'update' | 'skip'
  },
): Promise<ExtensionRunResult> {
  if (!config.folder) throw new ValidationError('Choose a Mica folder.')
  const facts = await meetingFacts(ctx.meeting, true)
  const name = docName(NAME_PATTERN, facts)
  const done = (d: { id: string; url: string }, action: keyof typeof LABELS): ExtensionRunResult => ({
    url: d.url,
    label: LABELS[action],
    // Stored unencrypted by Quill: names, ids and links only, never the note.
    artifacts: [{ label: name, type: 'doc', externalId: d.id, url: d.url }],
    data: { action },
  })

  const existing = await findExisting(config.folder, name, facts.id)
  if (existing && config.ifExists === 'skip') return done(existing, 'skipped')

  const body = await meetingBody(ctx, config.source, config.templateId)
  const doc = renderDoc(facts, body, { includeAttendees: true })
  if (!existing) return done(await createDoc(config.folder, name, doc), 'created')
  if (existing.content.trim() === doc.trim()) return done(existing, 'unchanged')

  if (isUntouched(existing.content, facts.id)) {
    await replaceIfUnchanged(existing.id, existing.content, doc)
    return done(existing, 'updated')
  }
  if (/<!--mica:s[+-]:/.test(existing.content)) {
    throw new UserError('The Mica doc for this meeting has suggestions waiting. Accept or reject them, then save again.')
  }
  // Someone edited or commented on it in Mica: propose the new text, never overwrite theirs.
  await suggestRewrite(existing.id, doc)
  return done(existing, 'suggested')
}
