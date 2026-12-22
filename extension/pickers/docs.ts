import type { HydrateArgs, HydrateResult, PickerArgs, PickerResult } from '@quill/sdk'
import { outline, searchDocs } from '../lib/mica'
import { pickerFailure } from '../lib/picker'

export async function search({ query, signal }: PickerArgs): Promise<PickerResult> {
  if (query.trim().length < 2) return { candidates: [] }
  try {
    const docs = await searchDocs(query, undefined, signal)
    return {
      candidates: docs
        .filter((d) => /\.md$/i.test(d.name))
        .map((d) => ({ id: d.id, label: d.name.replace(/\.md$/i, ''), sublabel: d.path })),
    }
  } catch (err) {
    return pickerFailure(err)
  }
}

export async function hydrate({ ids, signal }: HydrateArgs): Promise<HydrateResult> {
  const found = await Promise.all(
    ids.map(async (id) => {
      try {
        return { id, label: (await outline(String(id), signal)).name.replace(/\.md$/i, '') }
      } catch (err) {
        // A deleted or hidden doc must not break the whole form.
        if ((err as { code?: string }).code === 'external-service') return { id, label: 'Doc unavailable' }
        throw err
      }
    }),
  )
  return Object.fromEntries(found.map((d) => [String(d.id), d]))
}
