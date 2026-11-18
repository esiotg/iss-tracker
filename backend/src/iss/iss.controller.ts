import { Controller } from '@nestjs/common';
import { IssService } from './iss.service.js';

@Controller('iss')
export class IssController {
  constructor(private readonly issService: IssService) {}
}
