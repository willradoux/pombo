import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import type { SendEmail } from './emails.schemas';
export type DeliveryJob = SendEmail & { id: string; attempts: number };
export abstract class DeliveryRepository {
  abstract claim(): Promise<DeliveryJob | null>;
  abstract markSent(id: string): Promise<void>;
  abstract markFailed(job: DeliveryJob): Promise<void>;
}

@Injectable()
export class PostgresDeliveryRepository extends DeliveryRepository {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  claim(): Promise<DeliveryJob | null> {
    return this.db.transaction(async (client) => {
      // SMTP has no idempotency API. An interrupted send requires manual review.
      await client.query(
        `UPDATE "Email" SET status='failed', "lockedAt"=NULL, "lastError"='Delivery outcome unknown; manual review required' WHERE status='sending' AND "lockedAt" < now()-interval '2 minutes'`,
      );
      await client.query(
        `UPDATE "Email" SET status='failed', "lastError"='Delivery attempts exhausted' WHERE status='queued' AND attempts >= $1`,
        [this.config.getOrThrow<number>('MAIL_MAX_ATTEMPTS')],
      );
      const result = await client.query<DeliveryJob>(
        `UPDATE "Email" SET status='sending', "lockedAt"=now(), attempts=attempts+1 WHERE id=(SELECT id FROM "Email" WHERE status='queued' AND "nextAttemptAt"<=now() ORDER BY "createdAt",id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id,"from","to",subject,text,html,attempts`,
      );
      return result.rows[0] ?? null;
    });
  }

  async markSent(id: string) {
    await this.db.query(
      `UPDATE "Email" SET status='sent', "sentAt"=now(), "lockedAt"=NULL, "lastError"=NULL WHERE id=$1 AND status='sending'`,
      [id],
    );
  }

  async markFailed(job: DeliveryJob) {
    const exhausted =
      job.attempts >= this.config.getOrThrow<number>('MAIL_MAX_ATTEMPTS');
    const delay = Math.min(
      3600000,
      this.config.getOrThrow<number>('MAIL_RETRY_DELAY_MS') *
        2 ** (job.attempts - 1),
    );
    await this.db.query(
      `UPDATE "Email" SET status=$2, "lockedAt"=NULL, "lastError"='Email delivery failed', "nextAttemptAt"=now()+($3 * interval '1 millisecond') WHERE id=$1 AND status='sending'`,
      [job.id, exhausted ? 'failed' : 'queued', delay],
    );
  }
}
