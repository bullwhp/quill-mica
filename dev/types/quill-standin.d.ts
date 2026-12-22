/**
 * STAND-IN types for the parts of Quill's SDK this extension uses, so `npm run check` works without the kit.
 * Not shipped. `scripts/validate.sh` checks against Quill's real types, which are the authority.
 */
declare module '@quill/sdk' {
  export interface Meeting { id: string; title: string | null; start: Date | null }
  export interface Note { id: string; template_id: string | null; title: string | null; body: string | null }
  export interface Minutes { meeting_id: string; body: string }
  export type TemplateId = string & { readonly __brand: 'TemplateId' }
  export interface ExtensionRunResult {
    url?: string
    label?: string
    artifacts?: { label: string; type: string; externalId: string; url?: string }[]
    data?: Record<string, unknown>
  }
  export interface PickerCandidate { id: string | number; label: string; sublabel?: string }
  export interface PickerArgs { query: string; cursor?: string; signal: AbortSignal }
  export interface PickerResult {
    candidates: PickerCandidate[]
    hasMore?: boolean
    emptyStateHint?: string
    error?: { code: 'not-connected' | 'rate-limited' | 'timeout' | 'unknown'; message: string }
  }
  export interface HydrateArgs { ids: Array<string | number>; signal: AbortSignal }
  export type HydrateResult = Record<string, PickerCandidate>
  export const meetings: { attendees(a: { meetingId: string }): Promise<{ email: string; displayName?: string }[]> }
  export const minutes: { get(a: { meetingId: string }): Promise<Minutes> }
  export const notes: {
    generate(a: { templateId: string; meetingId: string }): Promise<Note>
    list(a: { meetingId: string }): Promise<Note[]>
  }
}
declare module '@quill/sdk/errors' {
  export class UserError extends Error { code: string }
  export class ValidationError extends Error { code: string }
  export class ExternalServiceError extends Error {
    constructor(message: string, o?: { tags?: Record<string, string | number>; retryable?: boolean })
    code: string
    retryable: boolean
  }
}
declare module '@quill/lib/notes' { export function extractActionItems(md: string): string[] }
