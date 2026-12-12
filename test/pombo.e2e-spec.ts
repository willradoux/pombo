import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { PomboModule } from '../src/pombo.module';
import { configureApp } from '../src/configure-app';
import { Pool } from 'pg';
import { EmailWorker } from '../src/emails/email.worker';
import { MailTransport } from '../src/emails/mail.transport';

describe('Pombo email API with isolated local PostgreSQL', () => {
  let app: NestExpressApplication;
  let apiKey: string;
  let emailId: string;
  let worker: EmailWorker;
  let pool: Pool;
  const admin = process.env.ADMIN_API_KEY!;
  const from = 'test@pombo.example';
  beforeAll(async () => {
    const fixture = await Test.createTestingModule({
      imports: [PomboModule],
    }).compile();
    app = fixture.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    configureApp(app);
    await app.init();
    worker = app.get(EmailWorker);
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    const created = await request(app.getHttpServer())
      .post('/admin/api-keys')
      .set('x-admin-key', admin)
      .send({ name: 'e2e', senders: [from] })
      .expect(201);
    apiKey = created.body.key;
  });
  afterAll(async () => {
    await pool?.query('DELETE FROM "Email"');
    await pool?.query('DELETE FROM "ApiKey"');
    await app?.close();
    await pool?.end();
  });
  const payload = {
    from,
    to: ['recipient@example.test'],
    subject: 'Pombo e2e',
    text: 'No real email is sent',
  };
  it('reports Pombo and health', async () => {
    await request(app.getHttpServer())
      .get('/v1')
      .expect(200)
      .expect({ name: 'Pombo', stage: 'email-api', emailSendingEnabled: true });
    await request(app.getHttpServer()).get('/health').expect(200);
  });
  it('requires admin and provisions only a hashed API key', async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const r = await pool.query('SELECT hash FROM "ApiKey" WHERE hash=$1', [
        createHash('sha256').update(apiKey).digest('hex'),
      ]);
      expect(r.rowCount).toBe(1);
      expect(r.rows[0].hash).not.toBe(apiKey);
    } finally {
      await pool.end();
    }
  });
  it('authenticates and persists accepted request in PostgreSQL', async () => {
    const r = await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'e2e-idem-1')
      .send(payload)
      .expect(202);
    emailId = r.body.id;
    expect(r.body.status).toBe('queued');
  });
  it('returns same ID on idempotent retry', async () => {
    const r = await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'e2e-idem-1')
      .send(payload)
      .expect(202);
    expect(r.body.id).toBe(emailId);
  });
  it('rejects changed payload under same key', async () => {
    await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'e2e-idem-1')
      .send({ ...payload, subject: 'different' })
      .expect(409);
  });
  it('rejects missing or invalid API keys and sender spoofing', async () => {
    await request(app.getHttpServer())
      .post('/v1/emails')
      .send(payload)
      .expect(401);
    await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer invalid')
      .set('Idempotency-Key', 'bad')
      .send(payload)
      .expect(401);
    await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'bad-from')
      .send({ ...payload, from: 'spoof@example.test' })
      .expect(403);
  });
  it('isolates message lookup by API key', async () => {
    await request(app.getHttpServer())
      .get('/v1/emails/' + emailId)
      .set('Authorization', 'Bearer ' + apiKey)
      .expect(200);
    await request(app.getHttpServer())
      .get('/v1/emails/' + emailId)
      .set('Authorization', 'Bearer wrong')
      .expect(404);
  });
  it('worker marks an email sent with fake transport', async () => {
    const r = await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'worker-success')
      .send({ ...payload, subject: 'success' })
      .expect(202);
    await worker.tick();
    const row = await pool.query(
      'SELECT status,attempts,"sentAt" FROM "Email" WHERE id=$1',
      [r.body.id],
    );
    expect(row.rows[0].status).toBe('sent');
    expect(row.rows[0].attempts).toBe(1);
    expect(row.rows[0].sentAt).toBeTruthy();
  });
  it('retries transient delivery failure and marks sent', async () => {
    const r = await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'worker-retry')
      .send({ ...payload, subject: 'retry' })
      .expect(202);
    const spy = jest
      .spyOn(app.get(MailTransport), 'send')
      .mockRejectedValueOnce(new Error('transient'));
    await worker.tick();
    let row = await pool.query(
      'SELECT status,attempts,"lastError" FROM "Email" WHERE id=$1',
      [r.body.id],
    );
    expect(row.rows[0]).toMatchObject({
      status: 'queued',
      attempts: 1,
      lastError: 'Email delivery failed',
    });
    await pool.query('UPDATE "Email" SET "nextAttemptAt"=now() WHERE id=$1', [
      r.body.id,
    ]);
    spy.mockResolvedValue(undefined);
    await worker.tick();
    row = await pool.query(
      'SELECT status,attempts,"lastError" FROM "Email" WHERE id=$1',
      [r.body.id],
    );
    expect(row.rows[0]).toMatchObject({
      status: 'sent',
      attempts: 2,
      lastError: null,
    });
    spy.mockRestore();
  });
  it('flags an expired SMTP lease for manual review', async () => {
    const r = await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'worker-recovery')
      .send({ ...payload, subject: 'recovery' })
      .expect(202);
    await pool.query(
      `UPDATE "Email" SET status='sending',"lockedAt"=now()-interval '3 minutes' WHERE id=$1`,
      [r.body.id],
    );
    await worker.tick();
    const row = await pool.query(
      'SELECT status,attempts FROM "Email" WHERE id=$1',
      [r.body.id],
    );
    expect(row.rows[0]).toMatchObject({ status: 'failed', attempts: 0 });
  });

  it('returns 400 for invalid bodies and missing idempotency', async () => {
    await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .set('Idempotency-Key', 'invalid')
      .send({ from: 'invalid' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/v1/emails')
      .set('Authorization', 'Bearer ' + apiKey)
      .send(payload)
      .expect(400);
    await request(app.getHttpServer())
      .post('/admin/api-keys')
      .set('x-admin-key', admin)
      .send({ name: '' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/admin/api-keys')
      .send({ name: 'blocked', senders: [from] })
      .expect(401);
  });
  it('deduplicates simultaneous requests in PostgreSQL', async () => {
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app.getHttpServer())
          .post('/v1/emails')
          .set('Authorization', 'Bearer ' + apiKey)
          .set('Idempotency-Key', 'concurrent')
          .send(payload)
          .expect(202),
      ),
    );
    expect(new Set(responses.map((response) => response.body.id)).size).toBe(1);
    const rows = await pool.query(
      'SELECT count(*)::int AS count FROM "Email" WHERE "idempotencyKey"=$1',
      ['concurrent'],
    );
    expect(rows.rows[0].count).toBe(1);
  });
  it('enforces the global cap for concurrent requests, including sending emails', async () => {
    await pool.query(`UPDATE "Email" SET status='sent' WHERE status='queued'`);
    const config = app.get(ConfigService);
    config.set('QUEUE_MAX_PENDING', 1);
    try {
      const responses = await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          request(app.getHttpServer())
            .post('/v1/emails')
            .set('Authorization', 'Bearer ' + apiKey)
            .set('Idempotency-Key', 'capacity-' + index)
            .send(payload),
        ),
      );
      expect(
        responses.filter((response) => response.status === 202),
      ).toHaveLength(1);
      expect(
        responses.filter((response) => response.status === 429),
      ).toHaveLength(4);
      await pool.query(
        `UPDATE "Email" SET status='sending',"lockedAt"=now() WHERE status='queued'`,
      );
      await request(app.getHttpServer())
        .post('/v1/emails')
        .set('Authorization', 'Bearer ' + apiKey)
        .set('Idempotency-Key', 'capacity-sending')
        .send(payload)
        .expect(429);
    } finally {
      config.set('QUEUE_MAX_PENDING', 1000);
    }
  });
});
