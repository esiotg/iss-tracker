import { Test, TestingModule } from '@nestjs/testing';
import { IssController } from './iss.controller.js';
import { IssService } from './iss.service.js';

describe('IssController', () => {
  let controller: IssController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [IssController],
      providers: [IssService],
    }).compile();

    controller = module.get<IssController>(IssController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
