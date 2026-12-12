import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Controller('v1')
export class PomboController {
  constructor(private readonly config: ConfigService) {}
  @Get()
  info() {
    return {
      name: 'Pombo',
      stage: 'email-api',
      emailSendingEnabled: this.config.get('MAIL_TRANSPORT') !== 'disabled',
    };
  }
}
