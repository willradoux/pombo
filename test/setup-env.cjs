// Tests never load .env or credentials from the local application.
Object.assign(process.env, {
  NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '3300',
  DATABASE_URL: 'postgresql://pombo_test:pombo_test_local@127.0.0.1:55439/pombo_test',
  ADMIN_API_KEY: 'example-admin-key-for-local-tests-only',
  MAIL_TRANSPORT: 'fake', MAIL_WORKER_ENABLED: 'false',
  MAIL_MAX_ATTEMPTS: '5', MAIL_RETRY_DELAY_MS: '10',
  WORKER_CONCURRENCY: '2', QUEUE_POLL_INTERVAL_MS: '30000',
  QUEUE_BATCH_SIZE: '10', QUEUE_MAX_PENDING: '1000', DB_POOL_MAX: '3',
  MAIL_TIMEOUT_MS: '10000', BODY_LIMIT_KB: '64', TRUST_PROXY: '0',
  SMTP_HOST: '', SMTP_USER: '', SMTP_PASSWORD: '',
});
