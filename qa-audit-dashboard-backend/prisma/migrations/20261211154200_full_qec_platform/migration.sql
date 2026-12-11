-- CreateEnum
CREATE TYPE "rating_source" AS ENUM ('SELF_ASSESSMENT', 'AUDITOR_RATING');

-- CreateEnum
CREATE TYPE "evidence_review_status" AS ENUM ('PENDING', 'ACCEPTED', 'NEEDS_REVISION');

-- CreateEnum
CREATE TYPE "notification_type" AS ENUM ('AUDITOR_ASSIGNED', 'OBSERVATION_LOGGED', 'CAP_SUBMITTED', 'CAP_REOPENED', 'CAP_CLOSED', 'CAP_DUE_SOON', 'CAP_OVERDUE_ESCALATED', 'EVIDENCE_REVIEWED');

-- DropForeignKey
ALTER TABLE "criterion_ratings" DROP CONSTRAINT "criterion_ratings_auditor_id_fkey";

-- DropIndex
DROP INDEX "criterion_ratings_cycle_id_department_id_criterion_id_key";

-- DropIndex
DROP INDEX "criterion_ratings_cycle_id_department_id_idx";

-- AlterTable
ALTER TABLE "campuses" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "corrective_action_plans" ADD COLUMN "escalated_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "criteria" ADD COLUMN "weight" INTEGER NOT NULL DEFAULT 1;

-- AlterTable (rename auditor_id -> rated_by_id safely preserving existing ratings)
ALTER TABLE "criterion_ratings" RENAME COLUMN "auditor_id" TO "rated_by_id";
ALTER TABLE "criterion_ratings" ADD COLUMN "source" "rating_source" NOT NULL DEFAULT 'AUDITOR_RATING';

-- AlterTable
ALTER TABLE "evidences"
  ADD COLUMN "review_remarks" TEXT,
  ADD COLUMN "review_status" "evidence_review_status" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "reviewed_at" TIMESTAMPTZ,
  ADD COLUMN "reviewed_by_id" UUID,
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "observations" ADD COLUMN "carried_from_observation_id" UUID;

-- AlterTable
ALTER TABLE "programs" ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "checklist_templates" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "accreditation_body" VARCHAR(80) NOT NULL,
    "description" TEXT NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checklist_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_criteria" (
    "id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "template_criteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cap_evidences" (
    "id" UUID NOT NULL,
    "cap_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "stored_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "notes" TEXT,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cap_evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "notification_type" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "message" TEXT NOT NULL,
    "entity_type" VARCHAR(60),
    "entity_id" UUID,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "checklist_templates_code_key" ON "checklist_templates"("code");
CREATE INDEX "template_criteria_template_id_sort_order_idx" ON "template_criteria"("template_id", "sort_order");
CREATE UNIQUE INDEX "template_criteria_template_id_code_key" ON "template_criteria"("template_id", "code");
CREATE UNIQUE INDEX "cap_evidences_stored_name_key" ON "cap_evidences"("stored_name");
CREATE INDEX "cap_evidences_cap_id_idx" ON "cap_evidences"("cap_id");
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");
CREATE INDEX "criterion_ratings_cycle_id_department_id_source_idx" ON "criterion_ratings"("cycle_id", "department_id", "source");
CREATE UNIQUE INDEX "criterion_ratings_cycle_id_department_id_criterion_id_sourc_key" ON "criterion_ratings"("cycle_id", "department_id", "criterion_id", "source");
CREATE INDEX "evidences_review_status_idx" ON "evidences"("review_status");
CREATE INDEX "observations_carried_from_observation_id_idx" ON "observations"("carried_from_observation_id");

-- AddForeignKey
ALTER TABLE "checklist_templates" ADD CONSTRAINT "checklist_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "template_criteria" ADD CONSTRAINT "template_criteria_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "checklist_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "criterion_ratings" ADD CONSTRAINT "criterion_ratings_rated_by_id_fkey" FOREIGN KEY ("rated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "observations" ADD CONSTRAINT "observations_carried_from_observation_id_fkey" FOREIGN KEY ("carried_from_observation_id") REFERENCES "observations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "cap_evidences" ADD CONSTRAINT "cap_evidences_cap_id_fkey" FOREIGN KEY ("cap_id") REFERENCES "corrective_action_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cap_evidences" ADD CONSTRAINT "cap_evidences_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
