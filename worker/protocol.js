import { CommandError } from '../shared/state.js';

export const roomPattern = /^\/api\/rooms\/([a-z0-9-]{4,48})(?:\/(socket|command|subscription|history|photos\/[0-9a-f-]{36}))?$/;
export const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });

export function parseCommand(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > 300000) {
    throw new CommandError('This contribution is too large.', 413);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new CommandError('Invalid command JSON.');
  }
}

export async function readCommand(request) {
  const maxBytes = 300000;
  const tooLarge = () => new CommandError('This contribution is too large.', 413);
  if (Number(request.headers.get('Content-Length')) > maxBytes) throw tooLarge();
  if (!request.body) throw new CommandError('Invalid command JSON.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0,
    text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return parseCommand(text + decoder.decode());
}

export function failure(error) {
  if (error instanceof CommandError) return { error: error.message, status: error.status };
  // Keep the stack for Issues, without recording request bodies or platform error messages.
  const diagnostic = new Error('Notebook command failed');
  if (error instanceof Error && error.stack) {
    diagnostic.stack = [
      diagnostic.toString(),
      ...error.stack.split('\n').filter((line) => /^\s+at /.test(line)),
    ].join('\n');
  }
  console.error(diagnostic);
  return { error: 'Could not save this contribution. Please try again.', status: 500 };
}
