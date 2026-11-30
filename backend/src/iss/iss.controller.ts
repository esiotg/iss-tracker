import { Controller, Get } from '@nestjs/common';
import { IssService, IssPosition } from './iss.service.js';

@Controller('iss')
export class IssController {
  constructor(
    private readonly issService: IssService
  ) {}
  @Get('position')
  async getPosition(): Promise<IssPosition> {
    return this.issService.getPosition();
  }
}
