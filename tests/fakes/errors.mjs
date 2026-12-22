export class UserError extends Error { code = 'user-error' }
export class ValidationError extends Error { code = 'validation' }
export class ExternalServiceError extends Error {
  code = 'external-service'
  constructor(m, o = {}) { super(m); this.retryable = !!o.retryable; this.tags = o.tags }
}
