/** Reads a meeting's facts and text from Quill. */
import { meetings, minutes, notes, type Meeting, type Minutes, type Note } from '@quill/sdk'
import { UserError } from '@quill/sdk/errors'
import type { MeetingFacts } from './render'

interface Ctx {
  meeting: Meeting
  note?: Note
  minutes?: Minutes
}

export async function meetingFacts(meeting: Meeting, withAttendees: boolean): Promise<MeetingFacts> {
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
export function decodeBody(body: string): string {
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
export async function meetingBody(ctx: Ctx, source: 'note' | 'minutes', templateId?: string): Promise<string> {
  const id = ctx.meeting.id
  let body = source === 'minutes' ? filled(ctx.minutes?.body) || (await fetchMinutes(id)) : ''
  body = body || filled(ctx.note?.body) || (await findNote(id, templateId))
  if (!body) throw new UserError('This meeting has no note or minutes to save yet.')
  return decodeBody(body)
}
