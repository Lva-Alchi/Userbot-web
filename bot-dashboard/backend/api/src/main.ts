import 'reflect-metadata'
import { Logger, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { AppModule } from './app.module'
import { AllExceptionsFilter } from './common/all-exceptions.filter'
import { getEnv } from './config/env'

async function bootstrap(): Promise<void> {
  const env = getEnv()
  const app = await NestFactory.create(AppModule, { cors: { origin: env.WEB_URL, credentials: true } })
  app.use(helmet())
  app.use(cookieParser())
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }))
  app.useGlobalFilters(new AllExceptionsFilter())
  app.enableShutdownHooks()
  await app.listen(env.API_PORT, '127.0.0.1')
  Logger.log(`API listening on http://127.0.0.1:${env.API_PORT}`, 'Bootstrap')
}

void bootstrap()
