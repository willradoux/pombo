import type { SendEmail } from './emails.schemas';
export type StoredEmail = { id: string; status: string; createdAt: Date };
export abstract class EmailRepository {
  abstract enqueue(
    key: string,
    idempotency: string,
    payload: SendEmail,
  ): Promise<StoredEmail>;
  abstract find(key: string, id: string): Promise<StoredEmail | null>;
}
