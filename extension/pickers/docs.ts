import type { HydrateArgs, HydrateResult, PickerArgs, PickerResult } from '@quill/sdk'
import { outline, searchDocs, type DocRef } from '../lib/mica'
import { pickerFailure, resolved } from '../lib/picker'

export async function search({ query, signal }: PickerArgs): Promise<PickerResult> {
  if (query.trim().length < 2) return { candidates: [], emptyStateHint: 'Type to search your Mica docs.' }
  try {
    const docs = await searchDocs(query, undefined, signal)
    return {
      hasMore: false,
      candidates: docs
        .filter((d: DocRef) => /\.md$/i.test(d.name))
        .map((d: DocRef) => ({ id: d.id, label: d.name.replace(/\.md$/i, ''), sublabel: d.path })),
    }
  } catch (err) {
    return pickerFailure(err)
  }
}

export async function hydrate({ ids, signal }: HydrateArgs): Promise<HydrateResult> {
  const found = await Promise.allSettled(
    ids.map(async (id) => ({ id, label: (await outline(String(id), signal)).name.replace(/\.md$/i, '') })),
  )
  return resolved(found)
}
