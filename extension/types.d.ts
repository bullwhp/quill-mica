/** Picker-backed ID types. Each name matches a key under `pickers` in manifest.json. */
declare module '@quill/ext/mica' {
  /** A folder in Mica (pickers/folders.ts). */
  export type MicaFolderId = string & { readonly __brand: 'MicaFolderId' }
  /** A markdown doc in Mica (pickers/docs.ts). */
  export type MicaDocId = string & { readonly __brand: 'MicaDocId' }
}
