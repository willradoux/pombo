import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { PomboController } from './pombo.controller';
import { HealthModule } from './health/health.module';
import { EmailsModule } from './emails/emails.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnvironment,
    }),
    HealthModule,
    EmailsModule,
  ],
  controllers: [PomboController],
})
export class PomboModule {}
