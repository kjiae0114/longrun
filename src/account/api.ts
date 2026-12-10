export interface User {
  id: string;
  email: string;
  displayName: string;
}

export interface Session {
  user: User | null;
  csrfToken: string;
}

export const accountsEnabled = import.meta.env.VITE_LONGRUN_ACCOUNTS === 'true';

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api/${path}`, { ...options, headers, cache: 'no-store' });
  if (!response.ok) throw new ApiError(response.status);
  if (response.status === 204 || response.status === 201) return undefined as T;
  return response.json() as Promise<T>;
}

export function accountAction<T>(
  session: Session,
  path: string,
  method: string,
  value?: object,
) {
  const headers: Record<string, string> = { 'X-CSRF-TOKEN': session.csrfToken };
  if (session.user) headers['X-Longrun-Account'] = session.user.id;
  return api<T>(path, {
    method,
    headers,
    body: value === undefined ? undefined : JSON.stringify(value),
  });
}
