/**
 * @quill
 * @name Append to a Mica doc
 * @description Adds a meeting under a heading in an existing Mica doc, once per meeting.
 * @requires mica
 */
import type { ExtensionRunResult, Meeting, Minutes, Note } from '@quill/sdk'
import type { MicaDocId } from '@quill/ext/mica'
import { extractActionItems } from '@quill/lib/notes'
import { UserError, ValidationError } from '@quill/sdk/errors'
import { hasMeetingKey, matchHeadings, oneLine, renderBlock } from '../lib/render'
import { appendText, insertAfterSection, outline, readAll } from '../lib/mica'
import { meetingBody, meetingFacts } from '../lib/quill'

interface Config {
  /** @label Mica doc */
  doc: MicaDocId
  /** @label Under heading */
  heading: string
  /** @label Add */
  content: 'full-note' | 'action-items' | 'minutes'
  /** @label Create the heading if it's missing */
  createHeadingIfMissing: boolean
}

export async function run(ctx: { meeting: Meeting; note?: Note; minutes?: Minutes }, config: Config): Promise<ExtensionRunResult> {
  if (!config.doc) throw new ValidationError('Choose a Mica doc.')
  const wanted = oneLine(config.heading.replace(/^\s*#+\s*/, ''))
  if (!wanted) throw new UserError('Enter the heading to append under.')
  // The Run button has no dedupe, so the doc itself says whether this meeting is already in it.
  const current = await readAll(config.doc)
  const done = (action: 'appended' | 'skipped'): ExtensionRunResult => ({
    url: current.url,
    label: action === 'appended' ? `Added to ${current.name}` : `Already in ${current.name}`,
    artifacts: [{ label: current.name, type: 'doc', externalId: config.doc, url: current.url }],
    data: { action },
  })
  if (hasMeetingKey(current.content, ctx.meeting.id)) return done('skipped')

  const { headings } = await outline(config.doc)
  const matches = matchHeadings(headings, wanted)
  if (matches.length > 1) {
    throw new UserError(`"${current.name}" has ${matches.length} headings called "${wanted}". Rename one, or pick another.`)
  }
  if (!matches.length && !config.createHeadingIfMissing) {
    throw new UserError(`"${current.name}" has no heading called "${wanted}".`)
  }

  const facts = await meetingFacts(ctx.meeting, false)
  let body = await meetingBody(ctx, config.content === 'minutes' ? 'minutes' : 'note')
  if (config.content === 'action-items') {
    body = extractActionItems(body).map((item) => `- [ ] ${oneLine(item)}`).join('\n')
    if (!body) throw new UserError('No open action items found in this meeting note.')
  }

  if (matches.length) {
    await insertAfterSection(config.doc, matches[0].text, `\n${renderBlock(facts, body, matches[0].level)}`)
  } else {
    await appendText(config.doc, `\n\n## ${wanted}\n\n${renderBlock(facts, body, 2)}`)
  }
  return done('appended')
}
