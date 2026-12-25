import { prisma } from '../src/index.js'

async function main() {
  await prisma.plan.upsert({
    where: { name: 'Free' },
    update: {},
    create: { name: 'Free', priceMonthly: 0, maxBots: 1, maxMessages: 1000 }
  })
  await prisma.plan.upsert({
    where: { name: 'Pro' },
    update: {},
    create: { name: 'Pro', priceMonthly: 1990, maxBots: 5, maxMessages: 100000 }
  })
  console.log('Seeded plans.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
