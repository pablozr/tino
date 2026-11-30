export type Issue = { path?: string; message: string };

export type Result<T, E = Issue> = { ok: true; value: T } | { ok: false; error: E };
