/*
  Warnings:

  - You are about to drop the column `chapter` on the `sessions` table. All the data in the column will be lost.
  - You are about to drop the column `created_by` on the `sessions` table. All the data in the column will be lost.
  - You are about to drop the column `date` on the `sessions` table. All the data in the column will be lost.
  - You are about to drop the column `slot_minutes` on the `sessions` table. All the data in the column will be lost.
  - You are about to drop the column `title` on the `sessions` table. All the data in the column will be lost.
  - You are about to drop the `bookings` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `slots` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `opened_by_id` to the `sessions` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "QueueStatus" AS ENUM ('WAITING', 'CALLED', 'DONE', 'CANCELLED');

-- DropForeignKey
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_slot_id_fkey";

-- DropForeignKey
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_user_id_fkey";

-- DropForeignKey
ALTER TABLE "slots" DROP CONSTRAINT "slots_session_id_fkey";

-- AlterTable
ALTER TABLE "sessions" DROP COLUMN "chapter",
DROP COLUMN "created_by",
DROP COLUMN "date",
DROP COLUMN "slot_minutes",
DROP COLUMN "title",
ADD COLUMN     "opened_by_id" TEXT NOT NULL,
ALTER COLUMN "is_open" SET DEFAULT true;

-- DropTable
DROP TABLE "bookings";

-- DropTable
DROP TABLE "slots";

-- DropEnum
DROP TYPE "BookingStatus";

-- CreateTable
CREATE TABLE "queue_entries" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "chapter" INTEGER NOT NULL,
    "queue_number" INTEGER NOT NULL,
    "status" "QueueStatus" NOT NULL DEFAULT 'WAITING',
    "called_at" TIMESTAMP(3),
    "done_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "queue_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scores" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "graded_by_id" TEXT NOT NULL,
    "chapter" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "max_score" INTEGER NOT NULL DEFAULT 10,
    "feedback" TEXT,
    "queue_entry_id" TEXT,
    "graded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "queue_entries_session_id_queue_number_key" ON "queue_entries"("session_id", "queue_number");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_graded_by_id_fkey" FOREIGN KEY ("graded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
