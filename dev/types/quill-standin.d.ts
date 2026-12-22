/**
 * STAND-IN types, written from AGENT.md only, so the code can be type-checked without Quill's SDK.
 * Not shipped. Quill's own validate.js and sdk.d.ts are the authority.
 */
declare module '@quill/sdk' {
  export interface Meeting { id: string }
  export interface Note { id: string; body?: string }
  export interface Minutes { body: string }
  export type TemplateId = string
  export type MicaFolderId = string
  export type MicaDocId = string
  export interface PickerArgs { query: string; cursor?: string; signal?: AbortSignal }
  export interface Candidate { id: string | number; label: string; sublabel?: string }
  export interface PickerResult {
    candidates: Candidate[]
    nextCursor?: string
    error?: { code: 'not-connected' | 'rate-limited' | 'timeout' | 'unknown'; message: string }
  }
  export interface HydrateArgs { ids: (string | number)[]; signal?: AbortSignal }
  export type HydrateResult = Record<string, Candidate>
  export const meetings: { attendees(a: { meetingId: string }): Promise<unknown> }
  export const minutes: { get(a: { meetingId: string }): Promise<Minutes> }
  export const notes: {
    generate(a: { templateId: string; meetingId: string }): Promise<Note>
    list(a: { meetingId: string }): Promise<unknown>
  }
}
declare module '@quill/sdk/errors' {
  export class UserError extends Error { code: string }
  export class ExternalServiceError extends Error {
    constructor(message: string, o?: { tags?: Record<string, unknown>; retryable?: boolean })
    code: string
    retryable: boolean
  }
}
declare module '@quill/lib/notes' { export function extractActionItems(md: string): unknown }
declare module '@quill/mcp/mica' {
  type Call = (args: Record<string, unknown>, o?: { signal?: AbortSignal }) => Promise<unknown>
  export const mica: Record<'searchDocs' | 'listFolders' | 'listDocs' | 'getOutline' | 'readDoc' | 'createDoc' | 'editDoc', Call>
}
