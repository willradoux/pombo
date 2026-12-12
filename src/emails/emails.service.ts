import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailRepository } from './email.repository';
import {
  InvalidApiKeyError,
  ForbiddenSenderError,
  IdempotencyConflictError,
  QueueCapacityError,
} from './email.errors';
import type { SendEmail } from './emails.schemas';

@Injectable()
export class EmailsService {
  constructor(
    private readonly repo: EmailRepository,
    private readonly config: ConfigService,
  ) {}

  private key(header?: string) {
    const key = header?.startsWith('Bearer ') ? header.slice(7) : '';
    if (!key || key.length > 256) throw new UnauthorizedException();
    return key;
  }

  async send(
    auth: string | undefined,
    idempotency: string | undefined,
    payload: SendEmail,
  ) {
    const key = this.key(auth);
    if (!idempotency?.trim() || idempotency.length > 128)
      throw new BadRequestException('Idempotency-Key required (max 128 chars)');
    if (this.config.get('MAIL_TRANSPORT') === 'disabled')
      throw new ServiceUnavailableException('Email transport disabled');
    try {
      return await this.repo.enqueue(key, idempotency, payload);
    } catch (error) {
      if (error instanceof InvalidApiKeyError)
        throw new UnauthorizedException();
      if (error instanceof ForbiddenSenderError) throw new ForbiddenException();
      if (error instanceof IdempotencyConflictError)
        throw new ConflictException('Idempotency-Key payload mismatch');
      if (error instanceof QueueCapacityError)
        throw new HttpException(
          'Queue capacity reached',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      throw error;
    }
  }

  async get(auth: string | undefined, id: string) {
    const row = await this.repo.find(this.key(auth), id);
    if (!row) throw new NotFoundException();
    return row;
  }
}
