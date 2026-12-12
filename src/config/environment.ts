import { z } from 'zod';
const schema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3300),
    DATABASE_URL: z
      .string()
      .url()
      .refine((value) => /^postgres(ql)?:/.test(value)),
    ADMIN_API_KEY: z.string().min(32),
    MAIL_TRANSPORT: z.enum(['disabled', 'fake', 'smtp']).default('disabled'),
    MAIL_WORKER_ENABLED: z.enum(['true', 'false']).default('false'),
    MAIL_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
    MAIL_RETRY_DELAY_MS: z.coerce
      .number()
      .int()
      .min(10)
      .max(60000)
      .default(10000),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    TRUST_PROXY: z.coerce.number().int().min(0).max(1).default(0),
    BODY_LIMIT_KB: z.coerce.number().int().min(1).max(256).default(64),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(2),
    QUEUE_POLL_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(30000),
    QUEUE_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(10),
    QUEUE_MAX_PENDING: z.coerce.number().int().min(1).max(10000).default(1000),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(5).default(3),
    MAIL_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(30000)
      .default(10000),
  })
  .superRefine((value, ctx) => {
    const issue = (key: string) =>
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: 'Invalid configuration',
      });
    if (value.NODE_ENV === 'production' && value.MAIL_TRANSPORT === 'fake')
      issue('MAIL_TRANSPORT');
    if (
      value.NODE_ENV === 'production' &&
      value.ADMIN_API_KEY.startsWith('example-')
    )
      issue('ADMIN_API_KEY');
    if (value.MAIL_TRANSPORT === 'smtp' && !value.SMTP_HOST) issue('SMTP_HOST');
    if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASSWORD))
      issue('SMTP_PASSWORD');
    if (
      value.MAIL_WORKER_ENABLED === 'true' &&
      value.MAIL_TRANSPORT === 'disabled'
    )
      issue('MAIL_WORKER_ENABLED');
  });
export function validateEnvironment(input: Record<string, unknown>) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new Error(
      'Invalid environment: ' +
        [
          ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
        ].join(', '),
    );
  return result.data;
}
