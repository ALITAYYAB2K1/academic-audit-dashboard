import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  UserRole,
  CycleStatus,
  RatingValue,
  ObservationSeverity,
  ObservationStatus,
  CapStatus,
} from '../src/generated/prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding Academic Mock Audit database...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Departments
  const csDept = await prisma.department.upsert({
    where: { code: 'CS' },
    update: {},
    create: {
      code: 'CS',
      name: 'Department of Computer Science',
      faculty: 'School of Engineering & Applied Sciences',
    },
  });

  const seDept = await prisma.department.upsert({
    where: { code: 'SE' },
    update: {},
    create: {
      code: 'SE',
      name: 'Department of Software Engineering',
      faculty: 'School of Engineering & Applied Sciences',
    },
  });

  const eeDept = await prisma.department.upsert({
    where: { code: 'EE' },
    update: {},
    create: {
      code: 'EE',
      name: 'Department of Electrical Engineering',
      faculty: 'School of Engineering & Applied Sciences',
    },
  });

  // 2. Demo Users (Password for all: Password123!)
  const qaAdmin = await prisma.user.upsert({
    where: { email: 'admin@bu-qa.edu.pk' },
    update: {},
    create: {
      email: 'admin@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Dr. Kamran Tariq (QA Admin)',
      role: UserRole.QA_ADMIN,
    },
  });

  const auditor1 = await prisma.user.upsert({
    where: { email: 'auditor@bu-qa.edu.pk' },
    update: {},
    create: {
      email: 'auditor@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Dr. Ayesha Malik (Lead Auditor)',
      role: UserRole.AUDITOR,
    },
  });

  const focalCs = await prisma.user.upsert({
    where: { email: 'focal.cs@bu-qa.edu.pk' },
    update: {},
    create: {
      email: 'focal.cs@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Engr. Bilal Ahmed (CS Focal)',
      role: UserRole.DEPT_FOCAL_PERSON,
      departmentId: csDept.id,
    },
  });

  const focalSe = await prisma.user.upsert({
    where: { email: 'focal.se@bu-qa.edu.pk' },
    update: {},
    create: {
      email: 'focal.se@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Ms. Sana Qureshi (SE Focal)',
      role: UserRole.DEPT_FOCAL_PERSON,
      departmentId: seDept.id,
    },
  });

  // 3. Active Audit Cycle (idempotent check)
  let cycle = await prisma.auditCycle.findFirst({
    where: { academicTerm: 'Fall-2026' },
  });

  if (!cycle) {
    cycle = await prisma.auditCycle.create({
      data: {
        title: 'Fall 2026 Pre-Accreditation Mock Audit',
        academicTerm: 'Fall-2026',
        startDate: new Date('2026-11-30T00:00:00Z'),
        endDate: new Date('2026-12-31T23:59:59Z'),
        status: CycleStatus.ACTIVE,
        createdById: qaAdmin.id,
      },
    });
  }

  // 4. Checklist Criteria
  const criteriaSeed = [
    {
      code: 'CR-01',
      category: 'Course Files',
      title: 'Complete Course Folders Maintained',
      description: 'Updated syllabus, CLO-PLO mapping, attendance logs, and graded samples exist for all courses.',
      sortOrder: 1,
    },
    {
      code: 'CR-02',
      category: 'Exam Records',
      title: 'Exam Paper Moderation & OBE Alignment',
      description: 'Midterm and final exam papers are reviewed against Bloom taxonomy levels prior to printing.',
      sortOrder: 2,
    },
    {
      code: 'CR-03',
      category: 'Faculty Records',
      title: 'Faculty Qualification & Workload Compliance',
      description: 'HEC faculty ratio and PhD/MS qualification files are verified and up to date.',
      sortOrder: 3,
    },
    {
      code: 'CR-04',
      category: 'Student Feedback',
      title: 'Course Evaluation & Action Taken Report',
      description: 'Student feedback surveys collected and corrective notes documented for scores below 3.5/5.',
      sortOrder: 4,
    },
    {
      code: 'CR-05',
      category: 'Programme Documents',
      title: 'Curriculum Review & BoS Minutes',
      description: 'Board of Studies meeting minutes from the last academic year are signed and archived.',
      sortOrder: 5,
    },
    {
      code: 'CR-06',
      category: 'Lab Infrastructure',
      title: 'Lab Safety & Equipment Calibration Logs',
      description: 'Lab manuals, safety signage, and hardware inventory records are maintained.',
      sortOrder: 6,
    },
  ];

  const criteria = [];
  for (const item of criteriaSeed) {
    const c = await prisma.criterion.upsert({
      where: { cycleId_code: { cycleId: cycle.id, code: item.code } },
      update: {},
      create: { ...item, cycleId: cycle.id },
    });
    criteria.push(c);
  }

  // 5. Auditor Assignments
  for (const dept of [csDept, seDept, eeDept]) {
    await prisma.auditAssignment.upsert({
      where: {
        cycleId_departmentId_auditorId: {
          cycleId: cycle.id,
          departmentId: dept.id,
          auditorId: auditor1.id,
        },
      },
      update: {},
      create: {
        cycleId: cycle.id,
        departmentId: dept.id,
        auditorId: auditor1.id,
      },
    });
  }

  // 6. Initial Ratings for CS (gives 70% compliance: 3 Compliant + 1 Partial + 1 Non-Compliant + 1 NA -> 3.5 / 5 = 70%)
  const csRatings: { idx: number; rating: RatingValue; remarks: string }[] = [
    { idx: 0, rating: RatingValue.COMPLIANT, remarks: 'All sampled CS course folders verified.' },
    { idx: 1, rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Two elective papers missed moderation sign-off.' },
    { idx: 2, rating: RatingValue.COMPLIANT, remarks: 'HEC ratio and faculty dossiers complete.' },
    { idx: 3, rating: RatingValue.NON_COMPLIANT, remarks: 'No action-taken report filed for Fall low-score courses.' },
    { idx: 4, rating: RatingValue.COMPLIANT, remarks: 'Signed BoS minutes available.' },
    { idx: 5, rating: RatingValue.NA, remarks: 'Evaluated under central IT infrastructure audit.' },
  ];

  for (const r of csRatings) {
    await prisma.criterionRating.upsert({
      where: {
        cycleId_departmentId_criterionId: {
          cycleId: cycle.id,
          departmentId: csDept.id,
          criterionId: criteria[r.idx].id,
        },
      },
      update: {},
      create: {
        cycleId: cycle.id,
        departmentId: csDept.id,
        criterionId: criteria[r.idx].id,
        auditorId: auditor1.id,
        rating: r.rating,
        remarks: r.remarks,
      },
    });
  }

  // 7. Sample Observations & 1 Overdue CAP (idempotent check)
  const existingObs = await prisma.observation.count({ where: { cycleId: cycle.id } });
  if (existingObs === 0) {
    // Major NC with an OVERDUE CAP (targetDate in the past)
    const obs1 = await prisma.observation.create({
      data: {
        cycleId: cycle.id,
        departmentId: csDept.id,
        criterionId: criteria[3].id,
        auditorId: auditor1.id,
        severity: ObservationSeverity.MAJOR_NC,
        title: 'Missing Action-Taken Report on Student Feedback',
        description: 'Three undergraduate courses scored below 3.5/5 in student evaluations without documented remediation.',
        status: ObservationStatus.CAP_SUBMITTED,
      },
    });

    await prisma.correctiveActionPlan.create({
      data: {
        observationId: obs1.id,
        submittedById: focalCs.id,
        rootCause: 'Survey summaries were received late from the central portal without HoD review reminders.',
        correctiveAction: 'Conduct HoD review meetings with concerned faculty and upload signed remediation notes.',
        responsiblePerson: 'Dr. Tariq Mehmood (HoD CS)',
        targetDate: new Date('2026-12-05T00:00:00Z'), // Intentionally overdue
        status: CapStatus.SUBMITTED,
      },
    });

    // Minor NC currently OPEN (awaiting Focal Person CAP)
    await prisma.observation.create({
      data: {
        cycleId: cycle.id,
        departmentId: csDept.id,
        criterionId: criteria[1].id,
        auditorId: auditor1.id,
        severity: ObservationSeverity.MINOR_NC,
        title: 'Incomplete Exam Moderation Forms for Electives',
        description: 'Moderation checklists for two 7th-semester elective papers lacked course coordinator signatures.',
        status: ObservationStatus.OPEN,
      },
    });

    // SE Department Open OFI
    await prisma.observation.create({
      data: {
        cycleId: cycle.id,
        departmentId: seDept.id,
        criterionId: criteria[0].id,
        auditorId: auditor1.id,
        severity: ObservationSeverity.OFI,
        title: 'Standardize Digital Course Folder Naming',
        description: 'Adopt uniform semester-course folder naming across all SE faculty drives.',
        status: ObservationStatus.OPEN,
      },
    });

    // Seed Audit Log
    await prisma.auditLog.create({
      data: {
        actorId: qaAdmin.id,
        action: 'CYCLE_SEEDED',
        entityType: 'AuditCycle',
        entityId: cycle.id,
        metadata: { note: 'Initial demo baseline created', focalSe: focalSe.email },
      },
    });
  }

  console.log('Seed complete! Demo accounts (password: Password123!):');
  console.log(' - QA Admin : admin@bu-qa.edu.pk');
  console.log(' - Auditor  : auditor@bu-qa.edu.pk');
  console.log(' - CS Focal : focal.cs@bu-qa.edu.pk');
  console.log(' - SE Focal : focal.se@bu-qa.edu.pk');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
