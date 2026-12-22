/**
 * @quill
 * @description Saves a meeting's note or minutes as a doc in a Mica folder
 * @requires mica
 */
import type { MicaFolderId, TemplateId } from '@quill/sdk'
import { UserError } from '@quill/sdk/errors'
import { docName, isMeetingDoc, isUntouched, meetingKey, renderDoc } from '../lib/markdown'
import { createDoc, listFolderDocs, readAll, replaceIfUnchanged, searchDocs, suggestRewrite } from '../lib/mica'
import { meetingBody, meetingFacts, type Ctx } from '../lib/quill'

interface Config {
  folder: MicaFolderId
  source: 'note' | 'minutes'
  templateId?: TemplateId
  ifExists: 'update' | 'skip'
}

interface IntegrationConfig {
  titlePattern?: string
  includeAttendees?: boolean
}

type Action = 'created' | 'updated' | 'suggested' | 'unchanged' | 'skipped'

const MAX_CANDIDATES = 5

/** This meeting's doc in the folder. A name match covers a doc too new for search; search covers a renamed one. */
async function findExisting(folder: string, name: string, meetingId: string) {
  const [listed, found] = await Promise.all([listFolderDocs(folder), searchDocs(meetingKey(meetingId), folder)])
  const bare = (s: string) => s.replace(/\.md$/i, '')
  const ids = [...listed.filter((d) => bare(d.name) === name), ...found].map((d) => d.id).filter(Boolean)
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

export default async function run(ctx: Ctx, config: Config, extensionConfig?: IntegrationConfig) {
  const facts = await meetingFacts(ctx.meeting, extensionConfig?.includeAttendees ?? true)
  const name = docName(extensionConfig?.titlePattern || '{date} - {title}', facts)
  const done = (d: { id: string; url: string }, action: Action) => ({ docId: d.id, url: d.url, action })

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
