import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { SendEmail } from './emails.schemas';

export abstract class MailTransport {
  abstract send(message: SendEmail): Promise<void>;
}
export class DisabledMailTransport extends MailTransport {
  async send(): Promise<void> {
    throw new Error('Mail delivery disabled');
  }
}
export class FakeMailTransport extends MailTransport {
  async send(): Promise<void> {}
}

@Injectable()
export class SmtpMailTransport extends MailTransport {
  constructor(private readonly config: ConfigService) {
    super();
  }
  async send(message: SendEmail) {
    const port = this.config.getOrThrow<number>('SMTP_PORT');
    const timeout = this.config.getOrThrow<number>('MAIL_TIMEOUT_MS');
    const transport = nodemailer.createTransport({
      host: this.config.getOrThrow<string>('SMTP_HOST'),
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: this.config.get<string>('SMTP_USER')
        ? {
            user: this.config.getOrThrow<string>('SMTP_USER'),
            pass: this.config.getOrThrow<string>('SMTP_PASSWORD'),
          }
        : undefined,
      connectionTimeout: timeout,
      greetingTimeout: timeout,
      socketTimeout: timeout,
    });
    try {
      await transport.sendMail({
        from: message.from,
        to: message.to,
        subject: message.subject,
        text: message.text ?? undefined,
        html: message.html ?? undefined,
      });
    } catch {
      throw new Error('Mail provider unavailable');
    } finally {
      transport.close();
    }
  }
}
