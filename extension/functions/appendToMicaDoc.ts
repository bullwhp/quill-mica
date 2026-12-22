/**
 * @quill
 * @description Appends a meeting under a heading in an existing Mica doc
 * @requires mica
 */
import type { MicaDocId } from '@quill/sdk'
import { extractActionItems } from '@quill/lib/notes'
import { UserError } from '@quill/sdk/errors'
import { hasMeetingKey, matchHeadings, oneLine, renderBlock } from '../lib/markdown'
import { appendText, insertAfterSection, outline, readAll } from '../lib/mica'
import { meetingBody, meetingFacts, type Ctx } from '../lib/quill'

interface Config {
  doc: MicaDocId
  heading: string
  content: 'full-note' | 'action-items' | 'minutes'
  createHeadingIfMissing: boolean
}

/** UNVERIFIED: accepts strings or objects until extractActionItems' return type is checked. */
function toTaskList(items: unknown): string {
  const lines = (Array.isArray(items) ? items : []).map((item) => {
    const o = (item ?? {}) as Record<string, unknown>
    const words = typeof item === 'string' ? item : String(o.text ?? o.title ?? o.description ?? '')
    return oneLine(words).replace(/^[-*]\s+/, '').replace(/^\[[ xX]\]\s*/, '')
  })
  return lines.filter(Boolean).map((l) => `- [ ] ${l}`).join('\n')
}

export default async function run(ctx: Ctx, config: Config) {
  const wanted = oneLine(config.heading.replace(/^\s*#+\s*/, ''))
  if (!wanted) throw new UserError('Enter the heading to append under.')
  // The Run button has no dedupe, so the doc itself says whether this meeting is already in it.
  const current = await readAll(config.doc)
  const done = (action: 'appended' | 'skipped') => ({ docId: config.doc, url: current.url, action })
  if (hasMeetingKey(current.content, ctx.meeting.id)) return done('skipped')

  const { name, headings } = await outline(config.doc)
  const matches = matchHeadings(headings, wanted)
  if (matches.length > 1) {
    throw new UserError(`"${name}" has ${matches.length} headings called "${wanted}". Rename one, or pick another.`)
  }
  if (!matches.length && !config.createHeadingIfMissing) {
    throw new UserError(`"${name}" has no heading called "${wanted}".`)
  }

  const facts = await meetingFacts(ctx.meeting, false)
  let body = await meetingBody(ctx, config.content === 'minutes' ? 'minutes' : 'note')
  if (config.content === 'action-items') {
    body = toTaskList(extractActionItems(body))
    if (!body) throw new UserError('No action items found in this meeting note.')
  }

  if (matches.length) {
    await insertAfterSection(config.doc, matches[0].text, `\n${renderBlock(facts, body, matches[0].level)}`)
  } else {
    await appendText(config.doc, `\n\n## ${wanted}\n\n${renderBlock(facts, body, 2)}`)
  }
  return done('appended')
}
