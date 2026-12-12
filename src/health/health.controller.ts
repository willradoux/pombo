import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
@Controller()
export class HealthController {
  constructor(private readonly db: DatabaseService) {}
  @Get('health')
  health() {
    return { status: 'ok', service: 'pombo' };
  }
  @Get('ready')
  async ready() {
    try {
      await this.db.query('SELECT 1 FROM "Email" LIMIT 1');
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
    return { status: 'ok', service: 'pombo' };
  }
}
