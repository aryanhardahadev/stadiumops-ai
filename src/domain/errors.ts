import type { ApiError } from "./contracts";

export type ErrorCode = ApiError["error"]["code"];

export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status: number,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const notFound = (message: string) => new DomainError("NOT_FOUND", message, 404);
export const conflict = (message: string) => new DomainError("CONFLICT", message, 409);
export const policyBlocked = (message: string) => new DomainError("POLICY_BLOCKED", message, 422);
export const invalidTransition = (message: string) => new DomainError("INVALID_STATE_TRANSITION", message, 400);
export const payloadTooLarge = (message: string) => new DomainError("PAYLOAD_TOO_LARGE", message, 413);
export const safeModeFailed = (message: string) => new DomainError("SAFE_MODE_FAILED", message, 503, true);
