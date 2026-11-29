#!/usr/bin/env node
import { main } from './main.js';

// Editors can cancel over Node IPC on every OS, including Windows.
const abort = new AbortController();
const cancel = (message: unknown) => {
  if (message && typeof message === 'object' && 'type' in message && message.type === 'bddr.cancel') abort.abort();
};
if (process.send) process.on('message', cancel);
main(process.argv.slice(2), abort.signal).then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    process.stderr.write(`bddr: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
    process.exitCode = 2;
  },
).finally(() => process.off('message', cancel));
