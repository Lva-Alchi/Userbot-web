import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { Test } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import cookieParser from 'cookie-parser'
import { PrismaClient } from '@bot/db'
import { AppModule } from './app.module'
import { SessionService } from './auth/session.service'
import { getEnv } from './config/env'

const prisma = new PrismaClient()

describe('API integration (db + redis)', () => {
  let app: INestApplication
  let userId: string
  let cookie: string
  let csrf: string

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    app.use(cookieParser())
    await app.init()

    const user = await prisma.user.upsert({
      where: { email: `it-${Date.now()}@test.local` },
      update: {},
      create: { email: `it-${Date.now()}@test.local`, name: 'IT User', role: 'USER' },
    })
    userId = user.id

    const sessions = app.get(SessionService)
    const created = sessions.create(user.id, user.role)
    cookie = `sid=${created.token}`
    csrf = created.csrf
  })

  afterAll(async () => {
    await prisma.botInstance.deleteMany({ where: { userId } })
    await prisma.user.deleteMany({ where: { id: userId } })
    await prisma.$disconnect()
    await app.close()
  })

  it('reports readiness with db and redis checks', async () => {
    const res = await request(app.getHttpServer()).get('/health/ready').expect(200)
    expect(res.body.checks.db).toBe('ok')
    expect(res.body.checks.redis).toBe('ok')
  })

  it('exposes metrics in prometheus format', async () => {
    const res = await request(app.getHttpServer()).get('/health/metrics').expect(200)
    expect(res.text).toContain('process_uptime_seconds')
  })

  it('rejects unauthenticated bot listing', async () => {
    await request(app.getHttpServer()).get('/bots').expect(403)
  })

  it('returns the current user for a valid session', async () => {
    const res = await request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200)
    expect(res.body.id).toBe(userId)
    expect(res.body.csrfToken).toBe(csrf)
  })

  it('rejects a mutation without the csrf header', async () => {
    await request(app.getHttpServer())
      .post('/bots')
      .set('Cookie', cookie)
      .send({ name: 'x', channel: 'WHATSAPP', phoneNumber: '+628111222333' })
      .expect(400)
  })

  it('creates, updates, reads and deletes a bot', async () => {
    const created = await request(app.getHttpServer())
      .post('/bots')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrf)
      .send({
        name: 'IT Bot',
        channel: 'WHATSAPP',
        phoneNumber: '+628111222333',
        features: { autoReply: { enabled: true, keywords: ['hi'], response: 'hello' } },
      })
      .expect(201)

    const botId = created.body.id as string
    expect(created.body.features.autoReply.enabled).toBe(true)

    const patched = await request(app.getHttpServer())
      .patch(`/bots/${botId}`)
      .set('Cookie', cookie)
      .set('x-csrf-token', csrf)
      .send({ features: { autoReply: { enabled: false, keywords: [], response: '' } } })
      .expect(200)
    expect(patched.body.features.autoReply.enabled).toBe(false)

    const list = await request(app.getHttpServer()).get('/bots').set('Cookie', cookie).expect(200)
    expect(list.body.some((b: { id: string }) => b.id === botId)).toBe(true)

    await request(app.getHttpServer())
      .delete(`/bots/${botId}`)
      .set('Cookie', cookie)
      .set('x-csrf-token', csrf)
      .expect(200)

    await request(app.getHttpServer()).get(`/bots/${botId}`).set('Cookie', cookie).expect(404)
  })

  it('blocks admin routes for non-admin users', async () => {
    await request(app.getHttpServer()).get('/admin/users').set('Cookie', cookie).expect(403)
  })

  it('exposes the feature registry', async () => {
    const res = await request(app.getHttpServer()).get('/features').set('Cookie', cookie).expect(200)
    const keys = res.body.map((f: { key: string }) => f.key)
    expect(keys).toContain('autoReply')
    expect(keys).toContain('commands')
  })

  it('rejects an unknown feature key', async () => {
    await request(app.getHttpServer())
      .post('/bots')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrf)
      .send({ name: 'bad', channel: 'WHATSAPP', phoneNumber: '+628111222333', features: { nope: {} } })
      .expect(400)
  })

  it('has a valid env for tests', () => {
    expect(getEnv().DATABASE_URL).toContain('postgresql://')
  })
})
