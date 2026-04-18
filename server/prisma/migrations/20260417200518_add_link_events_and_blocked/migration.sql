-- AlterTable
ALTER TABLE "links" ADD COLUMN     "blocked" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "link_events" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "link_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "link_events_linkId_idx" ON "link_events"("linkId");

-- CreateIndex
CREATE INDEX "link_events_timestamp_idx" ON "link_events"("timestamp");

-- AddForeignKey
ALTER TABLE "link_events" ADD CONSTRAINT "link_events_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "links"("id") ON DELETE CASCADE ON UPDATE CASCADE;
