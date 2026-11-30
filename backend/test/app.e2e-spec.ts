import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/iss/position (GET)', () => {
    return request(app.getHttpServer())
      .get('/iss/position')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual(
          expect.objectContaining({
            latitude: expect.any(Number),
            longitude: expect.any(Number),
            altitude: expect.any(Number),
            velocity: expect.any(Number),
            timestamp: expect.any(Number),
          }),
        );
      });
  });

  afterEach(async () => {
    await app.close();
  });
});
