/** An error whose message is safe to show to the user. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

/** Clamp any input to an integer between min and max (falls back to `fallback`). */
export const toInt = (value, { min = 1, max = 99, fallback = 1 } = {}) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
};

/** Escape % and _ so user text cannot act as a LIKE wildcard. */
export const likePattern = (text) => `%${String(text).replace(/[\\%_]/g, '\\$&')}%`;
