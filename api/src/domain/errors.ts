export type DomainErrorCode =
  | 'validation_error'
  | 'unauthorized'
  | 'invalid_credentials'
  | 'forbidden'
  | 'not_found'
  | 'email_taken'
  | 'invalid_transition'
  | 'file_too_large'
  | 'unsupported_type'

/** Erro de regra de negócio. Quem o traduz para status HTTP é http/errors.ts. */
export class DomainError extends Error {
  constructor(
    public code: DomainErrorCode,
    message: string,
  ) {
    super(message)
  }
}
