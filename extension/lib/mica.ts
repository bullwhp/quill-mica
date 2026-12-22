/** Every Mica call goes through here. */
import { mica } from '@quill/mcp/mica'
import { ExternalServiceError } from '@quill/sdk/errors'
import type { Heading } from './render'

type Json = Record<string, unknown>
type Tool = (params: Json, options?: { signal?: AbortSignal }) => Promise<unknown>
type Tools = Record<'searchDocs' | 'listFolders' | 'listDocs' | 'getOutline' | 'readDoc' | 'createDoc' | 'editDoc', Tool>

/** Quill's generated types leave out the `signal` option every method takes, so the tools are typed here. */
const tools = () => mica as unknown as Tools

export class MicaError extends ExternalServiceError {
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
export function unwrap(raw: unknown): Json {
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

export interface DocRef {
  id: string
  name: string
  path: string
}

export async function searchDocs(query: string, folder?: string, signal?: AbortSignal): Promise<DocRef[]> {
  const args: Json = { query, limit: 25, snippets: false, ...(folder ? place(folder) : {}) }
  const r = await call(() => tools().searchDocs(args, { signal }))
  return rows(r.results).map((d) => ({ id: str(d.file_id), name: str(d.name), path: str(d.path) }))
}

export interface FolderRef {
  id: string
  path: string
}

/** Connected folders and their direct subfolders, or the subfolders of `parent` (an id or a path). */
export async function listFolders(parent?: string, signal?: AbortSignal): Promise<FolderRef[]> {
  const args: Json = { depth: 1, limit: 500 }
  if (parent) args.parent = parent
  const r = await call(() => tools().listFolders(args, { signal }))
  return rows(r.folders).map((f) => ({ id: str(f.id), path: str(f.path) }))
}

export async function folderPath(id: string, signal?: AbortSignal): Promise<string> {
  const r = await call(() => tools().listFolders({ parent: id, depth: 0 }, { signal }))
  return str((r.parent as Json | undefined)?.path)
}

/** Docs directly in a folder, newest first. Mica's table view: `columns` plus `groups[].rows`. */
export async function listFolderDocs(folder: string): Promise<DocRef[]> {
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

export async function outline(docId: string, signal?: AbortSignal): Promise<{ name: string; url: string; headings: Heading[] }> {
  const r = await call(() => tools().getOutline({ file_id: docId }, { signal }))
  return {
    name: str(r.name),
    url: str(r.url),
    headings: rows(r.headings).map((h) => ({ index: Number(h.index), level: Number(h.level), text: str(h.text) })),
  }
}

/** The whole document. A partial read throws, so nothing is ever rewritten from half a doc. */
export async function readAll(docId: string): Promise<{ content: string; name: string; url: string }> {
  const r = await call(() => tools().readDoc({ file_id: docId, max_chars: 1_000_000 }))
  if (typeof r.content !== 'string') throw new MicaError('Mica returned no text for that doc.')
  if (r.truncated === true) throw new MicaError('That Mica doc is too long to update safely.')
  return { content: r.content, name: str(r.name).replace(/\.md$/i, ''), url: str(r.url) }
}

export async function createDoc(folder: string, name: string, content: string): Promise<{ id: string; url: string }> {
  // A meeting note may repeat itself: keep it as it is rather than have the save refused.
  const r = await call(() => tools().createDoc({ ...place(folder), name, content, allow_repeated_content: true }))
  const id = str(r.file_id)
  if (!id) throw new MicaError('Mica did not confirm the new doc.')
  return { id, url: str(r.url) }
}

/** Swap `before` for `after`. Mica refuses it if the doc changed since it was read. */
export async function replaceIfUnchanged(docId: string, before: string, after: string): Promise<void> {
  await call(() =>
    tools().editDoc({ file_id: docId, edits: [{ find: before, replace: after }], allow_repeated_content: true }),
  )
}

export async function suggestRewrite(docId: string, after: string): Promise<void> {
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

export async function insertAfterSection(docId: string, headingText: string, text: string): Promise<void> {
  // By heading text, not index: Mica refuses it if the heading moved or was duplicated since the read.
  await call(() =>
    tools().editDoc({
      file_id: docId,
      edits: [{ op: 'insert', text, at: { after: headingText } }],
      allow_repeated_content: true,
    }),
  )
}

export async function appendText(docId: string, text: string): Promise<void> {
  await call(() => tools().editDoc({ file_id: docId, edits: [{ op: 'append', text }], allow_repeated_content: true }))
}
