import { ConfigService } from '@nestjs/config';
import { EmailWorker } from './email.worker';
import { DeliverEmail } from './deliver-email';

describe('EmailWorker scheduling', () => {
  it('limits concurrent deliveries and does not overlap batches', async () => {
    const config = new ConfigService({
      WORKER_CONCURRENCY: 2,
      QUEUE_BATCH_SIZE: 4,
    });
    const job = {
      id: 'id',
      attempts: 1,
      from: 'a@example.test',
      to: ['b@example.test'],
      subject: 'test',
      text: 'test',
    };
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    let active = 0;
    let peak = 0;
    const mail = {
      send: jest.fn(async () => {
        active++;
        peak = Math.max(peak, active);
        await waiting;
        active--;
      }),
    };
    const repo = {
      claim: jest.fn().mockResolvedValue(job),
      markSent: jest.fn().mockResolvedValue(undefined),
      markFailed: jest.fn(),
    };
    const worker = new EmailWorker(config, repo, new DeliverEmail(repo, mail));
    const first = worker.tick();
    const second = worker.tick();
    expect(first).toBe(second);
    await Promise.resolve();
    expect(mail.send).toHaveBeenCalledTimes(2);
    release();
    await first;
    expect(peak).toBe(2);
    expect(mail.send).toHaveBeenCalledTimes(4);
    await worker.onModuleDestroy();
    await worker.tick();
    expect(mail.send).toHaveBeenCalledTimes(4);
  });
});
