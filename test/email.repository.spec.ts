import { DeliverEmail } from '../src/emails/deliver-email';
import { EmailsService } from '../src/emails/emails.service';
import { ConfigService } from '@nestjs/config';
import {
  InvalidApiKeyError,
  IdempotencyConflictError,
  QueueCapacityError,
} from '../src/emails/email.errors';
const payload = {
  from: 'robot@example.test',
  to: ['user@example.test'],
  subject: 'Hello',
  text: 'World',
};
describe('email use cases', () => {
  it.each([
    [new InvalidApiKeyError(), 401],
    [new IdempotencyConflictError(), 409],
    [new QueueCapacityError(), 429],
  ])('maps repository failure to HTTP', async (error, status) => {
    const service = new EmailsService(
      { enqueue: jest.fn().mockRejectedValue(error), find: jest.fn() },
      new ConfigService({ MAIL_TRANSPORT: 'fake' }),
    );
    await expect(
      service.send('Bearer key', 'request', payload),
    ).rejects.toMatchObject({ status });
  });
  it('rejects missing idempotency before persisting', async () => {
    const repo = { enqueue: jest.fn(), find: jest.fn() };
    const service = new EmailsService(
      repo,
      new ConfigService({ MAIL_TRANSPORT: 'fake' }),
    );
    await expect(
      service.send('Bearer key', undefined, payload),
    ).rejects.toMatchObject({ status: 400 });
    expect(repo.enqueue).not.toHaveBeenCalled();
  });
  it('does not reschedule an email when saving acceptance fails', async () => {
    const repo = {
      claim: jest.fn(),
      markSent: jest.fn().mockRejectedValue(new Error('DB unavailable')),
      markFailed: jest.fn(),
    };
    const mail = { send: jest.fn().mockResolvedValue(undefined) };
    await expect(
      new DeliverEmail(repo, mail).execute({
        ...payload,
        id: 'id',
        attempts: 1,
      }),
    ).rejects.toThrow('DB unavailable');
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(repo.markFailed).not.toHaveBeenCalled();
  });
  it('reschedules a transport failure', async () => {
    const repo = {
      claim: jest.fn(),
      markSent: jest.fn(),
      markFailed: jest.fn().mockResolvedValue(undefined),
    };
    const job = { ...payload, id: 'id', attempts: 1 };
    await new DeliverEmail(repo, {
      send: jest.fn().mockRejectedValue(new Error('private provider error')),
    }).execute(job);
    expect(repo.markFailed).toHaveBeenCalledWith(job);
    expect(repo.markSent).not.toHaveBeenCalled();
  });
});
