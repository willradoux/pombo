import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { ApiKeysController } from './api-keys.controller';
import { ApiKeysRepository } from './api-keys.repository';
import { ApiKeysService } from './api-keys.service';
import {
  DisabledMailTransport,
  FakeMailTransport,
  SmtpMailTransport,
  MailTransport,
} from './mail.transport';
import { EmailsController } from './emails.controller';
import { EmailsService } from './emails.service';
import { EmailWorker } from './email.worker';
import { EmailRepository } from './email.repository';
import { PostgresEmailRepository } from './postgres-email.repository';
import {
  DeliveryRepository,
  PostgresDeliveryRepository,
} from './delivery.repository';
import { DeliverEmail } from './deliver-email';

@Module({
  imports: [DatabaseModule],
  controllers: [EmailsController, ApiKeysController],
  providers: [
    EmailsService,
    ApiKeysService,
    ApiKeysRepository,
    EmailWorker,
    SmtpMailTransport,
    { provide: EmailRepository, useClass: PostgresEmailRepository },
    { provide: DeliveryRepository, useClass: PostgresDeliveryRepository },
    {
      provide: MailTransport,
      inject: [ConfigService, SmtpMailTransport],
      useFactory: (config: ConfigService, smtp: SmtpMailTransport) => {
        if (config.get('MAIL_TRANSPORT') === 'smtp') return smtp;
        return config.get('MAIL_TRANSPORT') === 'fake'
          ? new FakeMailTransport()
          : new DisabledMailTransport();
      },
    },
    {
      provide: DeliverEmail,
      inject: [DeliveryRepository, MailTransport],
      useFactory: (repo: DeliveryRepository, mail: MailTransport) =>
        new DeliverEmail(repo, mail),
    },
  ],
})
export class EmailsModule {}
