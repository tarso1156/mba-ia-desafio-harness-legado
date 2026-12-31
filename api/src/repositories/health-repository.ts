import { prisma } from './prisma'

export interface HealthRepository {
  ping(): Promise<unknown>
}

export const healthRepository: HealthRepository = {
  ping: () => prisma.$queryRaw`SELECT 1`,
}
