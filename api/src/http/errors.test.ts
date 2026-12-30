import type { Request, Response } from 'express'
import { describe, expect, it } from 'vitest'
import { DomainError, type DomainErrorCode } from '../domain/errors'
import { errorHandler } from './errors'

function respond(err: unknown) {
  const sent: { status?: number; body?: unknown } = {}
  const res = {
    status(status: number) {
      sent.status = status
      return this
    },
    json(body: unknown) {
      sent.body = body
      return this
    },
  }
  errorHandler(err, {} as Request, res as unknown as Response, () => {})
  return sent
}

// Este mapa é parte do contrato da API: mudar um status aqui quebra quem consome.
const contract: [DomainErrorCode, number][] = [
  ['validation_error', 422],
  ['unauthorized', 401],
  ['invalid_credentials', 401],
  ['forbidden', 403],
  ['not_found', 404],
  ['email_taken', 409],
  ['invalid_transition', 409],
  ['file_too_large', 413],
  ['unsupported_type', 415],
]

describe('errorHandler', () => {
  it.each(contract)('responde %s com %i', (code, status) => {
    expect(respond(new DomainError(code, 'motivo'))).toEqual({ status, body: { error: code, message: 'motivo' } })
  })
})
