import { Global, Module } from '@nestjs/common';
import { MailController } from './mail.controller';
import { MailScheduler } from './mail.scheduler';
import { MailService } from './mail.service';

@Global()
@Module({
  controllers: [MailController],
  providers: [MailService, MailScheduler],
  exports: [MailService],
})
export class MailModule {}
