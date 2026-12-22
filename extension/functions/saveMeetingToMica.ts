/**
 * @quill
 * @name Save meeting to Mica
 * @description Saves a meeting's note or minutes as a doc in a Mica folder. Never overwrites edits made in Mica.
 * @requires mica
 */
import type { ExtensionRunResult, Meeting, Minutes, Note, TemplateId } from '@quill/sdk'
import type { MicaFolderId } from '@quill/ext/mica'
import { UserError, ValidationError } from '@quill/sdk/errors'
import { docName, isMeetingDoc, isUntouched, meetingKey, renderDoc } from '../lib/render'
import { createDoc, listFolderDocs, readAll, replaceIfUnchanged, searchDocs, suggestRewrite, type DocRef } from '../lib/mica'
import { meetingBody, meetingFacts } from '../lib/quill'

interface Config {
  /** @label Mica folder */
  folder: MicaFolderId
  /** @label Save */
  source: 'note' | 'minutes'
  /** @label Note template (when run without a note) */
  templateId?: TemplateId
  /** @label If already saved */
  ifExists: 'update' | 'skip'
}

interface IntegrationConfig {
  titlePattern?: string
  includeAttendees?: boolean
}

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

export async function run(
  ctx: { meeting: Meeting; note?: Note; minutes?: Minutes },
  config: Config,
  extensionConfig?: IntegrationConfig,
): Promise<ExtensionRunResult> {
  if (!config.folder) throw new ValidationError('Choose a Mica folder.')
  const facts = await meetingFacts(ctx.meeting, extensionConfig?.includeAttendees ?? true)
  const name = docName(extensionConfig?.titlePattern || '{date} - {title}', facts)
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
  const doc = renderDoc(facts, body, { includeAttendees: extensionConfig?.includeAttendees ?? true })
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
