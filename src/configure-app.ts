import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { json } from 'express';
import helmet from 'helmet';

export function configureApp(app: NestExpressApplication) {
  const config = app.get(ConfigService);
  app.set('trust proxy', config.get<number>('TRUST_PROXY') || false);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(json({ limit: config.getOrThrow<number>('BODY_LIMIT_KB') * 1024 }));
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
}
