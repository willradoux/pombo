import type { DeliveryRepository, DeliveryJob } from './delivery.repository';
import type { MailTransport } from './mail.transport';

// Application use case: independent of timers, HTTP and SQL.
export class DeliverEmail {
  constructor(
    private readonly deliveries: DeliveryRepository,
    private readonly mail: MailTransport,
  ) {}
  async execute(job: DeliveryJob) {
    try {
      await this.mail.send(job);
    } catch {
      await this.deliveries.markFailed(job);
      return;
    }
    // A DB failure after SMTP acceptance must not trigger an immediate resend.
    await this.deliveries.markSent(job.id);
  }
}
