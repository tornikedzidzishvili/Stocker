import type { ApiResponse } from "@/lib/types";

/**
 * Thrown for every non-success outcome so React Query's `error` branch is the
 * single place a view has to handle failure — HTTP errors, `{ ok: false }`
 * envelopes and unparseable bodies all arrive here.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }

  /** A route that does not exist yet (a backend still being built). */
  get isMissing(): boolean {
    return this.status === 404;
  }
}

function isApiResponse<T>(value: unknown): value is ApiResponse<T> {
  return typeof value === "object" && value !== null && "ok" in value;
}

async function unwrap<T>(res: Response): Promise<T> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiError(
      res.ok
        ? "The server sent a response we could not read."
        : `Request failed (${res.status}).`,
      res.status,
    );
  }

  if (isApiResponse<T>(body)) {
    if (body.ok) return body.data;
    throw new ApiError(body.error, res.status, body.code);
  }

  throw new ApiError(
    res.ok
      ? "The server sent an unexpected response."
      : `Request failed (${res.status}).`,
    res.status,
  );
}

function withQuery(path: string, params?: QueryParams): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

/** GET a route and unwrap its `ApiResponse` envelope. */
export async function fetcher<T>(
  path: string,
  params?: QueryParams,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(withQuery(path, params), {
    signal,
    headers: { accept: "application/json" },
  });
  return unwrap<T>(res);
}

/** POST / PATCH / DELETE with a JSON body, same envelope handling. */
export async function mutator<T>(
  path: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: unknown,
): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined
      ? { accept: "application/json" }
      : { accept: "application/json", "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return unwrap<T>(res);
}

/**
 * Human-readable text for anything a query can throw. Views should render this
 * rather than `error.message` directly, so a missing backend reads as "not
 * ready yet" instead of a raw 404.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.isMissing) return "This part of the app is not available yet.";
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
