import { describe, expect, it } from 'vitest'
import { DomainError } from '../domain/errors'
import type { Attachment, Ticket } from '../domain/ticket'
import type { CurrentUser } from '../domain/user'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService } from './attachment-service'

const ticket: Ticket = {
  id: 't1',
  title: 'Boleto errado',
  description: 'O valor do boleto veio errado',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'pending',
  customerId: 'c1',
  assigneeId: null,
  createdAt: new Date(2024, 0, 1),
  updatedAt: new Date(2024, 0, 1),
}

const fakeTicketService = {
  async getById(user: CurrentUser, id: string) {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new DomainError('not_found', 'Chamado não encontrado')
    }
    return ticket
  },
}

const fakeAttachments: AttachmentRepository = {
  create: async (data): Promise<Attachment> => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

const owner: CurrentUser = { id: 'c1', role: 'customer' }

function file(size: number, mimetype: string) {
  return { size, mimetype, originalname: 'arquivo', buffer: Buffer.from('') }
}

describe('AttachmentService', () => {
  // Nenhum caso daqui chega a gravar no disco.
  const service = new AttachmentService(fakeAttachments, fakeTicketService, 'pasta-nao-usada')

  it('exige arquivo', async () => {
    await expect(service.upload(owner, 't1', undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    await expect(service.upload(owner, 't1', file(5 * 1024 * 1024 + 1, 'text/plain'))).rejects.toMatchObject({
      code: 'file_too_large',
    })
  })

  it('recusa tipo não suportado', async () => {
    await expect(service.upload(owner, 't1', file(10, 'image/gif'))).rejects.toMatchObject({ code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    await expect(service.upload({ id: 'c2', role: 'customer' }, 't1', undefined)).rejects.toMatchObject({ code: 'not_found' })
  })
})
