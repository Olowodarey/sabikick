import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Validate + strip unknown fields on every request body.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Allow the Next.js frontend (localhost:3000 by default) to call the API.
  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN?.split(',') ?? ['http://localhost:3000'],
  });

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  console.log(`SabiKick backend listening on http://localhost:${port}`);
}
void bootstrap();
