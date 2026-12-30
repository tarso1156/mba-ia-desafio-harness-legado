import type { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private health: HealthRepository) {}

  /** Falha se o banco não responde. */
  async check() {
    await this.health.ping()
  }
}
