import { afterEach } from 'vitest';

// Tests that only compute never let the worker read its messages, and after 60 s of that Vitest reports an error.
afterEach(() => new Promise<void>((resolve) => setImmediate(resolve)));
