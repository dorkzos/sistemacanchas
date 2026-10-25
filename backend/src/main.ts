import 'reflect-metadata';
import 'pg';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import type { Request, Response } from 'express';
import { json, urlencoded } from 'express';

async function createApp() {
  const app = await NestFactory.create(AppModule);

  // Permite recibir imágenes en base64 (el límite por defecto es de 100 KB)
  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ limit: '5mb', extended: true }));

  app.setGlobalPrefix('api');
  const configuredOrigins = process.env.FRONTEND_URL
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: configuredOrigins?.length
      ? [
          ...new Set([
            ...configuredOrigins,
            'http://localhost:3000',
            'http://127.0.0.1:3000',
            'http://localhost:3001',
            'http://127.0.0.1:3001',
          ]),
        ]
      : true,
    credentials: true,
  });

  // Habilitar validación automática de DTOs en todas las rutas
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Remueve propiedades no incluidas en el DTO
      forbidNonWhitelisted: true, // Retorna error si envían propiedades extra
      transform: true, // Transforma automáticamente los tipos de datos
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  return app;
}

async function bootstrap() {
  const app = await createApp();

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Servidor corriendo en puerto: ${port}`);
}

const vercelServer = process.env.VERCEL
  ? createApp().then(async (app) => {
      await app.init();
      return app.getHttpAdapter().getInstance();
    })
  : undefined;

export default async function handler(request: Request, response: Response) {
  if (!vercelServer) {
    response.status(500).json({ message: 'Servidor fuera del entorno esperado.' });
    return;
  }

  const server = await vercelServer;
  return server(request, response);
}

if (!process.env.VERCEL) {
  void bootstrap();
}