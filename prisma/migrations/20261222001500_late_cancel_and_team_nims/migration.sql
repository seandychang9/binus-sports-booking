-- AlterTable
ALTER TABLE "User" ADD COLUMN "lateCancelStrikes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "bookingSuspendedUntil" DATETIME;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "matchFormat" TEXT;
ALTER TABLE "Booking" ADD COLUMN "isLateCancel" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "BookingParticipant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookingId" TEXT NOT NULL,
    "nim" TEXT NOT NULL,
    "fullName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BookingParticipant_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BookingParticipant_nim_idx" ON "BookingParticipant"("nim");

-- CreateIndex
CREATE UNIQUE INDEX "BookingParticipant_bookingId_nim_key" ON "BookingParticipant"("bookingId", "nim");
