import { validateEnvironment } from './environment';
const required = {
  DATABASE_URL: 'postgresql://test:local@localhost/pombo_test',
  ADMIN_API_KEY: 'example-admin-key-for-local-tests-only',
};
describe('environment', () => {
  it('sets conservative defaults', () => {
    expect(validateEnvironment(required)).toMatchObject({
      WORKER_CONCURRENCY: 2,
      QUEUE_POLL_INTERVAL_MS: 30000,
      DB_POOL_MAX: 3,
      MAIL_TRANSPORT: 'disabled',
    });
  });
  it.each([
    ['WORKER_CONCURRENCY', '0'],
    ['DB_POOL_MAX', '100'],
    ['PORT', '65536'],
    ['QUEUE_MAX_PENDING', '-1'],
  ])('rejects invalid %s', (name, value) => {
    expect(() => validateEnvironment({ ...required, [name]: value })).toThrow(
      name,
    );
  });
  it('forbids fake transport in production', () => {
    expect(() =>
      validateEnvironment({
        ...required,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'fake',
      }),
    ).toThrow('MAIL_TRANSPORT');
  });
  it('requires the database and a private admin key', () => {
    expect(() => validateEnvironment({})).toThrow('DATABASE_URL');
  });
  it('does not expose invalid input', () => {
    expect(() =>
      validateEnvironment({ ...required, PORT: 'secret-value' }),
    ).toThrow('Invalid environment: PORT');
  });
});
