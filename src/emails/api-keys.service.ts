import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { ApiKeysRepository } from './api-keys.repository';

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly config: ConfigService,
    private readonly keys: ApiKeysRepository,
  ) {}

  async create(
    adminKey: string | undefined,
    input: { name: string; senders: string[] },
  ) {
    const hash = (value: string) => createHash('sha256').update(value).digest();
    const expected = this.config.getOrThrow<string>('ADMIN_API_KEY');
    if (!adminKey || !timingSafeEqual(hash(adminKey), hash(expected)))
      throw new UnauthorizedException();
    const key = 'pmb_' + randomBytes(32).toString('base64url');
    await this.keys.create(
      randomUUID(),
      input.name,
      hash(key).toString('hex'),
      input.senders,
    );
    return { key, ...input };
  }
}
