import { Module } from '@nestjs/common';
import { IssService } from './iss.service.js';
import { IssController } from './iss.controller.js';

@Module({
  controllers: [IssController],
  providers: [IssService],
  exports: [IssService],
})
export class IssModule {}
