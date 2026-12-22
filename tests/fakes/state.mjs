export const s = (globalThis.__fake ??= {})
export function reset() {
  Object.assign(s, { docs: new Map(), calls: [], fail: null, generatedCount: 0, searchLag: false, wrap: true,
    minutes: {}, notes: {}, generated: 'Generated body', attendees: [{ email: 'a@x.io', displayName: 'Ana' }, { email: 'b@x.io' }] })
}
