import { prisma } from './prisma'

export type LinkEventType = 'started' | 'paused' | 'completed' | 'blocked' | 'unblocked'

export async function createLinkEvent(
  linkId: string,
  event: LinkEventType,
  note?: string
): Promise<void> {
  await prisma.linkEvent.create({ data: { linkId, event, note } })
}

/**
 * Creates a 'completed' event only if one doesn't already exist for this link.
 * Prevents duplicate completion events from concurrent workers.
 */
export async function createCompletionEventOnce(linkId: string, totalSent: number): Promise<void> {
  const existing = await prisma.linkEvent.findFirst({
    where: { linkId, event: 'completed' },
  })
  if (!existing) {
    await createLinkEvent(linkId, 'completed', `${totalSent} click totali raggiunti`)
  }
}
