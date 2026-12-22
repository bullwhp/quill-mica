import { s } from './state.mjs'
const nf = () => Object.assign(new Error('nf'), { code: 'not-found' })
export const meetings = { attendees: async () => s.attendees }
export const minutes = { get: async ({ meetingId }) => { if (!s.minutes[meetingId]) throw nf(); return { body: s.minutes[meetingId] } } }
export const notes = { generate: async () => ({ id: 'g', body: (s.generatedCount = (s.generatedCount ?? 0) + 1, s.generated) }), list: async ({ meetingId }) => s.notes[meetingId] ?? [] }
