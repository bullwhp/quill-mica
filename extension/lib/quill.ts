/**
 * The ONE file that knows Quill's data shapes.
 *
 * AGENT.md documents `meeting.id`, `note.body`, `minutes.body`, `minutes.get({ meetingId })` and
 * `notes.generate({ templateId, meetingId })`. Lines marked UNVERIFIED are read defensively until
 * checked against types/sdk.d.ts.
 */
import { meetings, minutes, notes, type Meeting, type Minutes, type Note } from '@quill/sdk'
import { UserError } from '@quill/sdk/errors'
import type { MeetingFacts } from './markdown'

type Loose = Record<string, unknown>

export interface Ctx {
  meeting: Meeting
  note?: Note
  minutes?: Minutes
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const isNotFound = (err: unknown) => (err as { code?: string }).code === 'not-found'

export async function meetingFacts(meeting: Meeting, withAttendees: boolean): Promise<MeetingFacts> {
  const m = meeting as unknown as Loose
  const rawStart = m.startTime ?? m.start ?? m.startedAt ?? m.date // UNVERIFIED
  const start = rawStart instanceof Date || typeof rawStart === 'string' || typeof rawStart === 'number' ? new Date(rawStart) : null
  let attendees: string[] = []
  if (withAttendees) {
    const found = (await meetings.attendees({ meetingId: meeting.id })) as unknown // UNVERIFIED arguments
    attendees = (Array.isArray(found) ? (found as Loose[]) : []).map((a) => text(a.name) || text(a.email)).filter(Boolean)
  }
  return {
    id: meeting.id,
    title: text(m.title) || text(m.name), // UNVERIFIED
    start: start && !Number.isNaN(start.getTime()) ? start : null,
    attendees,
  }
}

async function latestNote(meetingId: string): Promise<string> {
  const found = (await notes.list({ meetingId })) as unknown // UNVERIFIED arguments and order
  const list = Array.isArray(found) ? (found as Loose[]) : []
  const when = (n: Loose) => new Date(text(n.updatedAt) || text(n.createdAt) || 0).getTime()
  return text([...list].sort((a, b) => when(b) - when(a))[0]?.body)
}

/** The meeting's text: what the trigger handed over, else fetched, else a clear error. */
export async function meetingBody(ctx: Ctx, source: 'note' | 'minutes', templateId?: string): Promise<string> {
  let body = ''
  if (source === 'minutes') {
    body = text(ctx.minutes?.body)
    if (!body.trim()) {
      try {
        body = text((await minutes.get({ meetingId: ctx.meeting.id })).body)
      } catch (err) {
        if (!isNotFound(err)) throw err
      }
    }
  }
  if (!body.trim()) body = text(ctx.note?.body)
  if (!body.trim() && source === 'note' && templateId) {
    body = text((await notes.generate({ templateId, meetingId: ctx.meeting.id })).body)
  }
  if (!body.trim()) body = await latestNote(ctx.meeting.id)
  if (!body.trim()) throw new UserError('This meeting has no note or minutes to save yet.')
  return body
}
