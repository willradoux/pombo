import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeliveryRepository } from './delivery.repository';
import { DeliverEmail } from './deliver-email';

@Injectable()
export class EmailWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(EmailWorker.name);
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly config: ConfigService,
    private readonly deliveries: DeliveryRepository,
    private readonly deliver: DeliverEmail,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get('MAIL_WORKER_ENABLED') !== 'true') return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.config.getOrThrow<number>('QUEUE_POLL_INTERVAL_MS'));
    this.timer.unref();
    void this.tick();
  }

  tick(): Promise<void> {
    if (this.stopping) return Promise.resolve();
    this.active ??= this.runBatch()
      .catch(() => {
        this.logger.warn('Delivery batch postponed');
      })
      .finally(() => {
        this.active = undefined;
      });
    return this.active;
  }

  private async runBatch() {
    let remaining = this.config.getOrThrow<number>('QUEUE_BATCH_SIZE');
    const consume = async () => {
      while (!this.stopping && remaining-- > 0) {
        const job = await this.deliveries.claim();
        if (!job) return;
        await this.deliver.execute(job);
      }
    };
    // Wait for every slot even if one fails; shutdown must not close the pool early.
    const results = await Promise.allSettled(
      Array.from(
        { length: this.config.getOrThrow<number>('WORKER_CONCURRENCY') },
        consume,
      ),
    );
    if (results.some((result) => result.status === 'rejected'))
      throw new Error('Delivery batch failed');
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    await this.active;
  }
}
