import type { HydrateArgs, HydrateResult, PickerArgs, PickerResult } from '@quill/sdk'
import { folderPath, listFolders } from '../lib/mica'
import { pickerFailure } from '../lib/picker'

const leaf = (path: string) => path.split('/').pop() || path

/** Type words to match, or a path ending in "/" ("Mica Core/Features/") to look inside a deeper folder. */
export async function search({ query, signal }: PickerArgs): Promise<PickerResult> {
  try {
    const slash = query.lastIndexOf('/')
    const parent = slash > 0 ? query.slice(0, slash).trim() : undefined
    const words = query.slice(slash + 1).toLowerCase().split(/\s+/).filter(Boolean)
    const folders = await listFolders(parent, signal)
    return {
      candidates: folders
        .filter((f) => words.every((w) => f.path.toLowerCase().includes(w)))
        .slice(0, 50)
        .map((f) => ({ id: f.id, label: leaf(f.path), sublabel: f.path })),
    }
  } catch (err) {
    return pickerFailure(err)
  }
}

export async function hydrate({ ids, signal }: HydrateArgs): Promise<HydrateResult> {
  const found = await Promise.all(
    ids.map(async (id) => {
      try {
        const path = await folderPath(String(id), signal)
        return { id, label: leaf(path) || 'Mica folder', sublabel: path }
      } catch (err) {
        // A deleted or hidden folder must not break the whole form.
        if ((err as { code?: string }).code === 'external-service') return { id, label: 'Folder unavailable' }
        throw err
      }
    }),
  )
  return Object.fromEntries(found.map((f) => [String(f.id), f]))
}
