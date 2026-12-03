export type MobileErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'invalid_input'
  | 'trial_expired'
  | 'plan_limit'
  | 'plan_required'
  | 'locked_option'
  | 'managed_elsewhere'
  | 'server_error';

export function mobileJson<T>(data: T, status = 200): Response {
  return Response.json(data, { status });
}

export function mobileError(
  code: MobileErrorCode,
  message: string,
  status: number,
  field?: string,
): Response {
  return Response.json(
    { error: { code, message, ...(field ? { field } : {}) } },
    { status },
  );
}
