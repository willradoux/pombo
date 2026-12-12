import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import { EmailRepository, type StoredEmail } from './email.repository';
import {
  InvalidApiKeyError,
  ForbiddenSenderError,
  IdempotencyConflictError,
  QueueCapacityError,
} from './email.errors';
import type { SendEmail } from './emails.schemas';

@Injectable()
export class PostgresEmailRepository extends EmailRepository {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  enqueue(
    key: string,
    idempotency: string,
    payload: SendEmail,
  ): Promise<StoredEmail> {
    return this.db.transaction(async (client) => {
      // Serialize admission across replicas: idempotency and the global cap are atomic.
      await client.query('SELECT pg_advisory_xact_lock(72401)');
      const hash = createHash('sha256').update(key).digest('hex');
      const auth = await client.query<{ id: string; senders: string[] }>(
        'SELECT id, senders FROM "ApiKey" WHERE hash=$1 AND active=true FOR SHARE',
        [hash],
      );
      const owner = auth.rows[0];
      if (!owner) throw new InvalidApiKeyError();
      if (!owner.senders.includes(payload.from))
        throw new ForbiddenSenderError();
      const digest = createHash('sha256')
        .update(JSON.stringify(payload))
        .digest('hex');
      const prior = await client.query<StoredEmail & { payloadHash: string }>(
        'SELECT id,status,"createdAt","payloadHash" FROM "Email" WHERE "apiKeyId"=$1 AND "idempotencyKey"=$2',
        [owner.id, idempotency],
      );
      const existing = prior.rows[0];
      if (existing) {
        if (existing.payloadHash !== digest)
          throw new IdempotencyConflictError();
        return {
          id: existing.id,
          status: existing.status,
          createdAt: existing.createdAt,
        };
      }
      const count = await client.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM "Email" WHERE status IN ('queued','sending')`,
      );
      if (
        count.rows[0].count >=
        this.config.getOrThrow<number>('QUEUE_MAX_PENDING')
      )
        throw new QueueCapacityError();
      const result = await client.query<StoredEmail>(
        'INSERT INTO "Email" (id,"apiKeyId","idempotencyKey","payloadHash","from","to",subject,text,html) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,status,"createdAt"',
        [
          randomUUID(),
          owner.id,
          idempotency,
          digest,
          payload.from,
          payload.to,
          payload.subject,
          payload.text ?? null,
          payload.html ?? null,
        ],
      );
      return result.rows[0];
    });
  }

  async find(key: string, id: string): Promise<StoredEmail | null> {
    const hash = createHash('sha256').update(key).digest('hex');
    const result = await this.db.query<StoredEmail>(
      'SELECT e.id,e.status,e."createdAt" FROM "Email" e JOIN "ApiKey" k ON k.id=e."apiKeyId" WHERE k.hash=$1 AND k.active=true AND e.id=$2',
      [hash, id],
    );
    return result.rows[0] ?? null;
  }
}
