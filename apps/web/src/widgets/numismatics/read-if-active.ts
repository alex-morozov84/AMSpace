// A mount can be cancelled and restarted synchronously (e.g. React Strict Mode).
// Avoid sending the abandoned request and its browser-session probe to the server.
export async function readIfActive<T>(signal: AbortSignal, read: () => Promise<T>): Promise<T> {
  await Promise.resolve()
  signal.throwIfAborted()
  return read()
}
