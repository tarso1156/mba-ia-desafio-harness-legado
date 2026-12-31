import { prisma } from './prisma'
import type { Ticket, TicketDetails, TicketStatus } from '../domain/ticket'

export type TicketFilter = {
  customerId?: string
  status?: TicketStatus
}

export type TicketUpdate = Partial<Pick<Ticket, 'status' | 'assigneeId' | 'category' | 'priority' | 'triageStatus'>>

export interface TicketRepository {
  create(data: { title: string; description: string; customerId: string }): Promise<Ticket>
  findById(id: string): Promise<Ticket | null>
  findByIdWithDetails(id: string): Promise<TicketDetails | null>
  list(filter: TicketFilter, page: number, pageSize: number): Promise<{ items: Ticket[]; total: number }>
  listPendingTriage(limit: number): Promise<Ticket[]>
  update(id: string, data: TicketUpdate): Promise<Ticket>
}

export const ticketRepository: TicketRepository = {
  create: (data) => prisma.ticket.create({ data }),

  findById: (id) => prisma.ticket.findUnique({ where: { id } }),

  findByIdWithDetails: (id) =>
    prisma.ticket.findUnique({
      where: { id },
      include: {
        replies: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, name: true, role: true } } },
        },
        attachments: { orderBy: { createdAt: 'asc' } },
      },
    }),

  async list({ customerId, status }, page, pageSize) {
    // O Prisma ignora filtro undefined.
    const where = { customerId, status }
    const [items, total] = await Promise.all([
      prisma.ticket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.ticket.count({ where }),
    ])
    return { items, total }
  },

  listPendingTriage: (limit) =>
    prisma.ticket.findMany({ where: { triageStatus: 'pending' }, orderBy: { createdAt: 'asc' }, take: limit }),

  update: (id, data) => prisma.ticket.update({ where: { id }, data }),
}
