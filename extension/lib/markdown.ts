/** Pure markdown rendering. No I/O and no SDK imports, so it is fully unit-tested. */
import { fingerprint } from './hash'

export interface MeetingFacts {
  id: string
  title: string
  /** Null when Quill gives no start time. */
  start: Date | null
  attendees: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** One line of plain text: safe as a heading or a doc name. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function docName(pattern: string, m: MeetingFacts): string {
  // A function replacement, so "$&" in a meeting title stays literal.
  const name = pattern
    .replace(/\{date\}/g, () => (m.start ? isoDate(m.start) : ''))
    .replace(/\{title\}/g, () => oneLine(m.title) || 'Untitled meeting')
  const clean = oneLine(name.replace(/\//g, '-')).replace(/^[\s-]+|[\s-]+$/g, '')
  return (clean || 'Untitled meeting').slice(0, 180).trim()
}

export const meetingKey = (id: string) => `quill-meeting:${id}`

/** Whether `text` holds this meeting's key, and not merely one that starts with it. */
export function hasMeetingKey(text: string, id: string): boolean {
  const key = meetingKey(id)
  for (let at = text.indexOf(key); at !== -1; at = text.indexOf(key, at + 1)) {
    if (!/[A-Za-z0-9_-]/.test(text.charAt(at + key.length))) return true
  }
  return false
}

/** Whether the doc IS this meeting's saved doc. A log that merely holds an appended block of it is not. */
export function isMeetingDoc(doc: string, id: string): boolean {
  return doc.split('\n').some((l) => l.startsWith(`Saved from Quill · ${meetingKey(id)} · `))
}

/** Mica owns `<!--mica:...-->` markers: text from a meeting must never contain one. */
export function neutralizeMarkers(md: string): string {
  return md.replace(/<!--(\s*\/?mica:)/gi, '&lt;!--$1')
}

/** Shift headings so the shallowest sits at `top`. Fenced code is left alone. */
export function nestHeadings(md: string, top: number): string {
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

export function renderDoc(m: MeetingFacts, body: string, opts: { includeAttendees: boolean }): string {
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
export function isUntouched(doc: string, id: string): boolean {
  const m = /^([\s\S]*)\n---\s*\n+Saved from Quill · quill-meeting:(\S+) · rev:([0-9a-f]{8})\s*$/.exec(doc)
  return !!m && m[2] === id && revOf(m[1]) === m[3]
}

export function renderBlock(m: MeetingFacts, body: string, headingLevel: number): string {
  const level = Math.min(6, headingLevel + 1)
  const title = [m.start ? isoDate(m.start) : '', oneLine(m.title) || 'Untitled meeting'].filter(Boolean).join(' — ')
  const text = neutralizeMarkers(`${'#'.repeat(level)} ${title}`)
  return `${text}\n\n${cleanBody(body, Math.min(6, level + 1))}\n\nFrom Quill · ${meetingKey(m.id)}\n`
}

export interface Heading {
  index: number
  level: number
  text: string
}

export function matchHeadings(headings: Heading[], wanted: string): Heading[] {
  const norm = (s: string) => oneLine(s.replace(/^\s*#+\s*/, '')).toLowerCase()
  return headings.filter((h) => norm(h.text) === norm(wanted))
}
