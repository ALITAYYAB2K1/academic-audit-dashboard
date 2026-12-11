import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { applySecurityConfig } from './common/utils/security-setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });
  app.useLogger(app.get(Logger));
  const configService = app.get(ConfigService);

  applySecurityConfig(app, configService);

  if (configService.get<string>('ENABLE_SWAGGER') !== 'false') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Academic Mock Audit Portal API')
      .setDescription(
        'REST API for the BU Quality Directorate Portal — Academic Mock Audit Dashboard',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(configService.get('PORT') ?? 4000);
  await app.listen(port);
}
void bootstrap();
