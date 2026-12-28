export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type Issue = { path: string; code: string; message: string };

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function err<E>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}
