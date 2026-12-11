-- CreateEnum
CREATE TYPE "program_level" AS ENUM ('UNDERGRADUATE', 'GRADUATE', 'POSTGRADUATE', 'DIPLOMA');

-- CreateTable campuses first so existing departments can be backfilled safely
CREATE TABLE "campuses" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "type" VARCHAR(50) NOT NULL DEFAULT 'CAMPUS',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable programs
CREATE TABLE "programs" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "level" "program_level" NOT NULL,
    "accreditation_body" VARCHAR(80),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- AlterEnum user_role safely mapping legacy QA_ADMIN rows to SUPER_ADMIN
CREATE TYPE "user_role_new" AS ENUM ('SUPER_ADMIN', 'CAMPUS_ADMIN', 'AUDITOR', 'DEPT_FOCAL_PERSON');
ALTER TABLE "users" ALTER COLUMN "role" TYPE "user_role_new" USING (
  CASE
    WHEN "role"::text = 'QA_ADMIN' THEN 'SUPER_ADMIN'::"user_role_new"
    ELSE "role"::text::"user_role_new"
  END
);
ALTER TYPE "user_role" RENAME TO "user_role_old";
ALTER TYPE "user_role_new" RENAME TO "user_role";
DROP TYPE "public"."user_role_old";

-- DropIndex
DROP INDEX "departments_code_key";

-- AlterTable
ALTER TABLE "audit_cycles" ADD COLUMN "campus_id" UUID;
ALTER TABLE "departments" ADD COLUMN "campus_id" UUID;
ALTER TABLE "evidences" ADD COLUMN "program_id" UUID;
ALTER TABLE "observations" ADD COLUMN "program_id" UUID;
ALTER TABLE "users" ADD COLUMN "campus_id" UUID;

-- Backfill existing departments to default ISB-E8 campus if any rows exist
DO $$
DECLARE
  default_campus_id UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM "departments" WHERE "campus_id" IS NULL) THEN
    SELECT "id" INTO default_campus_id FROM "campuses" WHERE "code" = 'ISB-E8' LIMIT 1;
    IF default_campus_id IS NULL THEN
      default_campus_id := gen_random_uuid();
      INSERT INTO "campuses" ("id", "code", "name", "city", "type", "is_active", "created_at", "updated_at")
      VALUES (default_campus_id, 'ISB-E8', 'Islamabad E-8 Campus', 'Islamabad', 'CAMPUS', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    END IF;
    UPDATE "departments" SET "campus_id" = default_campus_id WHERE "campus_id" IS NULL;
  END IF;
END $$;

-- Enforce NOT NULL on departments.campus_id
ALTER TABLE "departments" ALTER COLUMN "campus_id" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "campuses_code_key" ON "campuses"("code");
CREATE INDEX "programs_department_id_idx" ON "programs"("department_id");
CREATE UNIQUE INDEX "programs_department_id_code_key" ON "programs"("department_id", "code");
CREATE INDEX "audit_cycles_campus_id_idx" ON "audit_cycles"("campus_id");
CREATE INDEX "departments_campus_id_idx" ON "departments"("campus_id");
CREATE UNIQUE INDEX "departments_campus_id_code_key" ON "departments"("campus_id", "code");
CREATE INDEX "evidences_program_id_idx" ON "evidences"("program_id");
CREATE INDEX "observations_program_id_idx" ON "observations"("program_id");
CREATE INDEX "users_campus_id_idx" ON "users"("campus_id");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "programs" ADD CONSTRAINT "programs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "users" ADD CONSTRAINT "users_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_cycles" ADD CONSTRAINT "audit_cycles_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "observations" ADD CONSTRAINT "observations_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
