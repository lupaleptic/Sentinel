// Keep the original database namespace so existing checkpoints, references,
// and performance history survive a change to the public feed label.
export const STORED_SOURCE = 'mexc-usdt-perpetual-v1';
export const storageKey = (key: string) => `${STORED_SOURCE}:${key}`;
