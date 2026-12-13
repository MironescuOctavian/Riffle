// The tests read the bundled font files from disk. This is all they use of
// Node, so it is declared here instead of pulling in the Node typings for the
// whole app.
declare module 'node:fs' {
  export function readFileSync(path: URL): Uint8Array
}
