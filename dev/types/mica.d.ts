/** Mica's MCP tools as this extension calls them. Quill generates its own version once Mica is connected. */
declare module '@quill/mcp/mica' {
  type Call = (args: Record<string, unknown>, o?: { signal?: AbortSignal }) => Promise<unknown>
  export const mica: Record<'searchDocs' | 'listFolders' | 'listDocs' | 'getOutline' | 'readDoc' | 'createDoc' | 'editDoc', Call>
}
