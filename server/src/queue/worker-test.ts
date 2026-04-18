/**
 * Standalone test worker script.
 * Usage: npm run worker:test
 *
 * Tests the full click pipeline:
 * 1. Rotates IP via AirProxy
 * 2. Launches Playwright in Stealth mode with mobile UA + viewport + referrer
 * 3. Navigates to TEST_URL
 * 4. Writes the outcome to ClickLog in the database
 */
import 'dotenv/config'
import { prisma } from '../utils/prisma'
import { executeClick } from '../automation/click-executor'

const TEST_URL = process.env.TEST_URL ?? 'https://example.com'
const TEST_LINK_ID = process.env.TEST_LINK_ID ?? 'test-link'

async function runWorkerTest() {
  console.log(`\n🚀 LinkTracker Worker Test`)
  console.log(`Target URL: ${TEST_URL}`)
  console.log(`---`)

  // Ensure a test link exists in the DB (or use existing one)
  let link = await prisma.link.findFirst({ where: { url: TEST_URL } })
  if (!link) {
    link = await prisma.link.create({
      data: { url: TEST_URL, targetDaily: 10, active: false },
    })
    console.log(`Created test link: ${link.id}`)
  }

  console.log(`Rotating IP via AirProxy...`)
  console.log(`Launching Playwright stealth browser...`)

  const result = await executeClick({ url: TEST_URL, linkId: link.id })

  console.log(`\n📊 Result:`)
  console.log(`  Success:   ${result.success}`)
  console.log(`  IP:        ${result.ip ?? 'unknown'}`)
  console.log(`  UA:        ${result.userAgent.substring(0, 60)}...`)
  console.log(`  Referrer:  ${result.referrer}`)
  console.log(`  Final URL: ${result.finalUrl ?? 'n/a'}`)
  console.log(`  Duration:  ${result.durationMs}ms`)
  if (result.errorMessage) {
    console.log(`  Error:     ${result.errorMessage}`)
  }

  // Write to ClickLog
  const log = await prisma.clickLog.create({
    data: {
      linkId: link.id,
      ipUsed: result.ip,
      userAgentUsed: result.userAgent,
      referrer: result.referrer,
      success: result.success,
      errorMessage: result.errorMessage,
      durationMs: result.durationMs,
    },
  })

  console.log(`\n✅ ClickLog written: ${log.id}`)
  await prisma.$disconnect()
}

runWorkerTest().catch((err) => {
  console.error('Worker test failed:', err)
  process.exit(1)
})
