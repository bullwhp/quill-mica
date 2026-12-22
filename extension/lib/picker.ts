import type { HydrateResult, PickerCandidate, PickerResult } from '@quill/sdk'

/** Environmental failures become an affordance in the picker; anything else is a bug and is thrown. */
export function pickerFailure(err: unknown): PickerResult {
  const e = err as { code?: string; retryable?: boolean; message?: string }
  if (e.code === 'not-connected') {
    return { candidates: [], error: { code: 'not-connected', message: 'Connect Mica in Settings → Integrations.' } }
  }
  if (e.code === 'external-service') {
    return { candidates: [], error: { code: e.retryable ? 'rate-limited' : 'unknown', message: e.message ?? 'Mica is unavailable.' } }
  }
  throw err
}

/** Ids that can't be read (deleted, hidden, offline) are left out, so a saved form still opens. */
export function resolved(found: PromiseSettledResult<PickerCandidate>[]): HydrateResult {
  const out: HydrateResult = {}
  for (const f of found) if (f.status === 'fulfilled') out[String(f.value.id)] = f.value
  return out
}
