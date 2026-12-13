export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(status: number, code: string | undefined, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiResponse(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
) {
  const csv = typeof File !== 'undefined' && body instanceof File;
  const response = await fetch(path, {
    method,
    signal,
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    headers:
      body === undefined
        ? undefined
        : { 'Content-Type': csv ? 'text/csv' : 'application/json' },
    body: csv ? body : JSON.stringify(body),
  }).catch((error) => {
    if (signal?.aborted) throw error;
    throw new Error('Не удалось связаться с сервером. Проверьте подключение.');
  });
  if (response.ok) return response;
  const detail = await response.json().catch(() => null);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new Event('session-expired'));
  }
  const message =
    response.status === 401
      ? path === '/auth/login'
        ? 'Сервер отклонил почту или пароль.'
        : 'Сессия истекла. Войдите снова.'
      : response.status === 403
        ? 'Нет доступа к этим данным или действию.'
        : (detail?.message ?? `Ошибка запроса: HTTP ${response.status}`);
  throw new ApiError(response.status, detail?.code, message);
}

export async function apiJson<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return (await apiResponse(path, method, body, signal)).json();
}

export function queryPath(path: string, params: Record<string, string>) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== ''),
  );
  return `${path}?${query}`;
}
