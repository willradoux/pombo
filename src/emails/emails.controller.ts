import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { EmailsService } from './emails.service';
import { sendEmailSchema, type SendEmail } from './emails.schemas';

@Controller('v1/emails')
export class EmailsController {
  constructor(private readonly emails: EmailsService) {}
  @Post()
  @HttpCode(202)
  async send(
    @Headers('authorization') auth: string | undefined,
    @Headers('idempotency-key') idempotency: string | undefined,
    @Body({ schema: sendEmailSchema }) payload: SendEmail,
  ) {
    const email = await this.emails.send(auth, idempotency, payload);
    return { id: email.id, status: email.status };
  }
  @Get(':id')
  get(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.emails.get(auth, id);
  }
}
