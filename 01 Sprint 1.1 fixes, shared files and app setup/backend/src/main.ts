// THE SERVER STARTS HERE. All addresses begin with /api, and only the allowed
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
// Include extra files on the live website
import './common/live-site-files';

// Start the server
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  // On the live website the screens have a different address, so allow it to connect (CORS)
  const origins = [process.env.FRONTEND_URL, ...(process.env.CORS_ORIGINS ?? '').split(',')]
    .map(origin => (origin ?? '').trim().replace(/\/+$/, ''))
    .filter(origin => /^https?:\/\//.test(origin));

  if (origins.length > 0) {
    app.enableCors({
      origin: origins,
      exposedHeaders: ['Content-Disposition'],
      maxAge: 86400,
    });
  }

  await app.listen(process.env.PORT || 3000);

  console.log('AI Hiring Copilot Backend Started');
}

bootstrap();
