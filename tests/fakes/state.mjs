export const s = (globalThis.__fake ??= {})
export function reset() {
  Object.assign(s, { docs: new Map(), calls: [], fail: null, searchLag: false, wrap: true,
    minutes: {}, notes: {}, generated: 'Generated body', attendees: [{ name: 'Ana' }, { email: 'b@x.io' }] })
}
