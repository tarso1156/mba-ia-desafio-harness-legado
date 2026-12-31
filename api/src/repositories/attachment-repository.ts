import { prisma } from './prisma'
import type { Attachment } from '../domain/ticket'

type NewAttachment = Omit<Attachment, 'id' | 'createdAt'>

export interface AttachmentRepository {
  create(data: NewAttachment): Promise<Attachment>
  findById(id: string): Promise<Attachment | null>
}

export const attachmentRepository: AttachmentRepository = {
  create: (data) => prisma.attachment.create({ data }),
  findById: (id) => prisma.attachment.findUnique({ where: { id } }),
}
