import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  CapStatus,
  CycleStatus,
  ObservationSeverity,
  ObservationStatus,
  PrismaClient,
  ProgramLevel,
  RatingValue,
  UserRole,
} from '../src/generated/prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

const CAMPUSES = [
  {
    code: 'ISB-E8',
    name: 'Islamabad E-8 Campus',
    city: 'Islamabad',
    type: 'CAMPUS',
  },
  {
    code: 'ISB-H11',
    name: 'Islamabad H-11 Campus',
    city: 'Islamabad',
    type: 'CAMPUS',
  },
  {
    code: 'KHI',
    name: 'Karachi Campus',
    city: 'Karachi',
    type: 'CAMPUS',
  },
  {
    code: 'LHR',
    name: 'Lahore Campus',
    city: 'Lahore',
    type: 'CAMPUS',
  },
  {
    code: 'HS-ISB',
    name: 'Health Sciences Campus Islamabad',
    city: 'Islamabad',
    type: 'HEALTH_SCIENCES',
  },
  {
    code: 'HS-KHI',
    name: 'Health Sciences Campus Karachi',
    city: 'Karachi',
    type: 'HEALTH_SCIENCES',
  },
  {
    code: 'IPP-KHI',
    name: 'Institute of Professional Psychology Karachi',
    city: 'Karachi',
    type: 'INSTITUTE',
  },
  {
    code: 'FIN-SCH',
    name: 'Finishing School',
    city: 'Islamabad',
    type: 'SCHOOL',
  },
  {
    code: 'NSH',
    name: 'National School of Hydrography',
    city: 'Karachi',
    type: 'CONSTITUENT_UNIT',
  },
  {
    code: 'NCMPR',
    name: 'National Centre for Maritime Policy Research',
    city: 'Karachi',
    type: 'CONSTITUENT_UNIT',
  },
  {
    code: 'ODL',
    name: 'Open & Distance Learning Directorate',
    city: 'Islamabad',
    type: 'DIRECTORATE',
  },
  {
    code: 'PNNC',
    name: 'PN Nursing College',
    city: 'Karachi',
    type: 'CONSTITUENT_UNIT',
  },
  {
    code: 'PNSL',
    name: 'PN School of Logistics',
    city: 'Karachi',
    type: 'CONSTITUENT_UNIT',
  },
  {
    code: 'SUM',
    name: 'School for Underwater Medicine',
    city: 'Karachi',
    type: 'CONSTITUENT_UNIT',
  },
];

async function upsertDepartmentWithPrograms(
  campusId: string,
  dept: {
    code: string;
    name: string;
    faculty: string;
    programs: {
      code: string;
      name: string;
      level: ProgramLevel;
      accreditationBody?: string;
    }[];
  },
) {
  const department = await prisma.department.upsert({
    where: { campusId_code: { campusId, code: dept.code } },
    update: { name: dept.name, faculty: dept.faculty },
    create: {
      campusId,
      code: dept.code,
      name: dept.name,
      faculty: dept.faculty,
    },
  });

  const programMap: Record<string, { id: string; code: string }> = {};
  for (const p of dept.programs) {
    const prog = await prisma.program.upsert({
      where: { departmentId_code: { departmentId: department.id, code: p.code } },
      update: {
        name: p.name,
        level: p.level,
        accreditationBody: p.accreditationBody ?? null,
      },
      create: {
        departmentId: department.id,
        code: p.code,
        name: p.name,
        level: p.level,
        accreditationBody: p.accreditationBody ?? null,
      },
    });
    programMap[p.code] = { id: prog.id, code: prog.code };
  }

  return { department, programs: programMap };
}

async function main() {
  console.log('Seeding Multi-Campus Bahria University Academic Mock Audit DB...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Seed all 14 Campuses / Constituent Units
  const campusMap: Record<string, { id: string; code: string }> = {};
  for (const c of CAMPUSES) {
    const campus = await prisma.campus.upsert({
      where: { code: c.code },
      update: { name: c.name, city: c.city, type: c.type },
      create: c,
    });
    campusMap[c.code] = { id: campus.id, code: campus.code };
  }

  const isbE8 = campusMap['ISB-E8'];
  const isbH11 = campusMap['ISB-H11'];
  const khi = campusMap['KHI'];
  const lhr = campusMap['LHR'];

  // 2. Seed Departments & Programs across ISB-E8, ISB-H11, KHI, LHR
  const e8Cs = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'CS',
    name: 'Department of Computer Science',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      {
        code: 'BS-CS',
        name: 'BS Computer Science',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
      {
        code: 'BS-IT',
        name: 'BS Information Technology',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
      {
        code: 'BS-AI',
        name: 'BS Artificial Intelligence',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
      {
        code: 'MS-CS',
        name: 'MS Computer Science',
        level: ProgramLevel.GRADUATE,
        accreditationBody: 'HEC',
      },
    ],
  });

  const e8Se = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'SE',
    name: 'Department of Software Engineering',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      {
        code: 'BS-SE',
        name: 'BS Software Engineering',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
      {
        code: 'MS-SE',
        name: 'MS Software Engineering',
        level: ProgramLevel.GRADUATE,
        accreditationBody: 'NCEAC',
      },
    ],
  });

  const e8Bba = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'BBA',
    name: 'Department of Management Sciences',
    faculty: 'Bahria Business School',
    programs: [
      {
        code: 'BBA',
        name: 'Bachelor of Business Administration',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NBEAC',
      },
      {
        code: 'MBA',
        name: 'Master of Business Administration',
        level: ProgramLevel.GRADUATE,
        accreditationBody: 'NBEAC',
      },
    ],
  });

  const e8Law = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'LAW',
    name: 'Department of Law',
    faculty: 'School of Law',
    programs: [
      {
        code: 'LLB',
        name: 'Bachelor of Laws (LLB 5-Year)',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'PBC',
      },
    ],
  });

  await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'MEDIA',
    name: 'Department of Media Studies',
    faculty: 'School of Humanities & Social Sciences',
    programs: [
      {
        code: 'BS-MEDIA',
        name: 'BS Media Studies',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'HEC',
      },
    ],
  });

  await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'EE',
    name: 'Department of Electrical Engineering',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      {
        code: 'BEE',
        name: 'BE Electrical Engineering',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'PEC',
      },
    ],
  });

  await upsertDepartmentWithPrograms(isbH11.id, {
    code: 'CS',
    name: 'Department of Computer Science (H-11)',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      {
        code: 'BS-CS',
        name: 'BS Computer Science',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
    ],
  });

  const khiCs = await upsertDepartmentWithPrograms(khi.id, {
    code: 'CS',
    name: 'Department of Computer Science (Karachi)',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      {
        code: 'BS-CS',
        name: 'BS Computer Science',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
      {
        code: 'BS-AI',
        name: 'BS Artificial Intelligence',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
    ],
  });

  const khiBba = await upsertDepartmentWithPrograms(khi.id, {
    code: 'BBA',
    name: 'Department of Management Sciences (Karachi)',
    faculty: 'Bahria Business School',
    programs: [
      {
        code: 'BBA',
        name: 'Bachelor of Business Administration',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NBEAC',
      },
    ],
  });

  const lhrCs = await upsertDepartmentWithPrograms(lhr.id, {
    code: 'CS',
    name: 'Department of Computer Science (Lahore)',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      {
        code: 'BS-CS',
        name: 'BS Computer Science',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
      {
        code: 'BS-IT',
        name: 'BS Information Technology',
        level: ProgramLevel.UNDERGRADUATE,
        accreditationBody: 'NCEAC',
      },
    ],
  });

  // 3. Seed Demo Users (Password for all: Password123!)
  const rector = await prisma.user.upsert({
    where: { email: 'rector@bu-qa.edu.pk' },
    update: {
      fullName: 'Vice Admiral (R) Rector — BU Head Office',
      role: UserRole.SUPER_ADMIN,
      campusId: null,
      departmentId: null,
    },
    create: {
      email: 'rector@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Vice Admiral (R) Rector — BU Head Office',
      role: UserRole.SUPER_ADMIN,
      campusId: null,
      departmentId: null,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin.isbe8@bu-qa.edu.pk' },
    update: {
      fullName: 'Dr. Kamran Tariq (ISB E-8 QA Director)',
      role: UserRole.CAMPUS_ADMIN,
      campusId: isbE8.id,
      departmentId: null,
    },
    create: {
      email: 'admin.isbe8@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Dr. Kamran Tariq (ISB E-8 QA Director)',
      role: UserRole.CAMPUS_ADMIN,
      campusId: isbE8.id,
      departmentId: null,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin.khi@bu-qa.edu.pk' },
    update: {
      fullName: 'Prof. Naeem Siddiqui (Karachi QA Director)',
      role: UserRole.CAMPUS_ADMIN,
      campusId: khi.id,
      departmentId: null,
    },
    create: {
      email: 'admin.khi@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Prof. Naeem Siddiqui (Karachi QA Director)',
      role: UserRole.CAMPUS_ADMIN,
      campusId: khi.id,
      departmentId: null,
    },
  });

  const auditor = await prisma.user.upsert({
    where: { email: 'auditor@bu-qa.edu.pk' },
    update: {
      fullName: 'Prof. Ayesha Siddiqui (Lead Auditor)',
      role: UserRole.AUDITOR,
      campusId: isbE8.id,
      departmentId: null,
    },
    create: {
      email: 'auditor@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Prof. Ayesha Siddiqui (Lead Auditor)',
      role: UserRole.AUDITOR,
      campusId: isbE8.id,
      departmentId: null,
    },
  });

  const focalCs = await prisma.user.upsert({
    where: { email: 'focal.cs@bu-qa.edu.pk' },
    update: {
      fullName: 'Dr. Bilal Ahmed (CS Focal Person)',
      role: UserRole.DEPT_FOCAL_PERSON,
      campusId: isbE8.id,
      departmentId: e8Cs.department.id,
    },
    create: {
      email: 'focal.cs@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Dr. Bilal Ahmed (CS Focal Person)',
      role: UserRole.DEPT_FOCAL_PERSON,
      campusId: isbE8.id,
      departmentId: e8Cs.department.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'focal.bba@bu-qa.edu.pk' },
    update: {
      fullName: 'Dr. Sana Javed (Management Sciences Focal)',
      role: UserRole.DEPT_FOCAL_PERSON,
      campusId: isbE8.id,
      departmentId: e8Bba.department.id,
    },
    create: {
      email: 'focal.bba@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Dr. Sana Javed (Management Sciences Focal)',
      role: UserRole.DEPT_FOCAL_PERSON,
      campusId: isbE8.id,
      departmentId: e8Bba.department.id,
    },
  });

  // 4. Active University-Wide Audit Cycle (campusId: null)
  const existingCycle = await prisma.auditCycle.findFirst({
    where: {
      title: 'Fall 2026 Pre-Accreditation Mock Audit',
      academicTerm: 'Fall 2026',
    },
  });

  const cycle =
    existingCycle ??
    (await prisma.auditCycle.create({
      data: {
        title: 'Fall 2026 Pre-Accreditation Mock Audit',
        academicTerm: 'Fall 2026',
        startDate: new Date('2026-09-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T23:59:59.000Z'),
        status: CycleStatus.ACTIVE,
        campusId: null,
        createdById: rector.id,
      },
    }));

  // 5. Standard HEC/QEC Criteria
  const criteriaSeed = [
    {
      code: 'CR-01',
      category: 'Curriculum & OBE',
      title: 'Course Files & CLO-PLO Mapping',
      description:
        'Complete course folders including syllabus, attendance, assessments, and verified CLO-to-PLO attainment mapping.',
      sortOrder: 1,
    },
    {
      code: 'CR-02',
      category: 'Faculty Governance',
      title: 'Faculty Qualification & Student-Faculty Ratio',
      description:
        'Verified PhD/MS faculty dossier meeting HEC/NCEAC/NBEAC ratio thresholds and specialization alignment.',
      sortOrder: 2,
    },
    {
      code: 'CR-03',
      category: 'Assessment Integrity',
      title: 'Exam Paper Moderation & Grading Rubrics',
      description:
        'Signed pre-exam moderation forms, Bloom taxonomy alignment, and standardized rubrics for midterms/finals.',
      sortOrder: 3,
    },
    {
      code: 'CR-04',
      category: 'Infrastructure & Labs',
      title: 'Computing Labs, Safety & Library Holdings',
      description:
        'Updated lab equipment inventory, licensed software compliance, safety checklists, and digital library access.',
      sortOrder: 4,
    },
    {
      code: 'CR-05',
      category: 'Continuous Quality Improvement',
      title: 'FYP Evaluation & Industrial Advisory Board (IAB)',
      description:
        'Minutes of IAB meetings, external examiner FYP evaluations, and documented CQI closure loops.',
      sortOrder: 5,
    },
  ];

  const criteriaByCode: Record<string, { id: string; code: string }> = {};
  for (const item of criteriaSeed) {
    const c = await prisma.criterion.upsert({
      where: { cycleId_code: { cycleId: cycle.id, code: item.code } },
      update: {
        category: item.category,
        title: item.title,
        description: item.description,
        sortOrder: item.sortOrder,
      },
      create: {
        cycleId: cycle.id,
        ...item,
      },
    });
    criteriaByCode[item.code] = { id: c.id, code: c.code };
  }

  // 6. Auditor Assignments (ISB-E8 CS, SE, BBA, Law)
  for (const deptId of [
    e8Cs.department.id,
    e8Se.department.id,
    e8Bba.department.id,
    e8Law.department.id,
  ]) {
    await prisma.auditAssignment.upsert({
      where: {
        cycleId_departmentId_auditorId: {
          cycleId: cycle.id,
          departmentId: deptId,
          auditorId: auditor.id,
        },
      },
      update: {},
      create: {
        cycleId: cycle.id,
        departmentId: deptId,
        auditorId: auditor.id,
      },
    });
  }

  // 7. Ratings across ISB-E8, KHI, LHR for realistic campusComparison
  const ratingsSeed: {
    departmentId: string;
    criterionCode: string;
    rating: RatingValue;
    remarks: string;
  }[] = [
    // ISB-E8 CS (70%)
    { departmentId: e8Cs.department.id, criterionCode: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'BS-CS and BS-IT course folders complete.' },
    { departmentId: e8Cs.department.id, criterionCode: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Faculty ratio meets NCEAC criteria.' },
    { departmentId: e8Cs.department.id, criterionCode: 'CR-03', rating: RatingValue.NON_COMPLIANT, remarks: 'BS-AI moderation sheets missing for 3 courses.' },
    { departmentId: e8Cs.department.id, criterionCode: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'AI & GPU labs well documented.' },
    { departmentId: e8Cs.department.id, criterionCode: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'IAB minutes pending dean sign-off.' },
    // ISB-E8 SE (90%)
    { departmentId: e8Se.department.id, criterionCode: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'Complete OBE alignment.' },
    { departmentId: e8Se.department.id, criterionCode: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'All PhD faculty dossiers verified.' },
    { departmentId: e8Se.department.id, criterionCode: 'CR-03', rating: RatingValue.COMPLIANT, remarks: 'Moderation signed prior to exams.' },
    { departmentId: e8Se.department.id, criterionCode: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'SE labs fully compliant.' },
    { departmentId: e8Se.department.id, criterionCode: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'CQI closure report partially updated.' },
    // ISB-E8 BBA (60%)
    { departmentId: e8Bba.department.id, criterionCode: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'BBA outlines updated.' },
    { departmentId: e8Bba.department.id, criterionCode: 'CR-02', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Visiting faculty dossiers incomplete.' },
    { departmentId: e8Bba.department.id, criterionCode: 'CR-03', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Rubrics missing for elective courses.' },
    { departmentId: e8Bba.department.id, criterionCode: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Case room and library verified.' },
    { departmentId: e8Bba.department.id, criterionCode: 'CR-05', rating: RatingValue.NON_COMPLIANT, remarks: 'No IAB meeting held in last 12 months.' },
    // KHI CS (80%)
    { departmentId: khiCs.department.id, criterionCode: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'Course folders verified.' },
    { departmentId: khiCs.department.id, criterionCode: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Faculty ratio compliant.' },
    { departmentId: khiCs.department.id, criterionCode: 'CR-03', rating: RatingValue.COMPLIANT, remarks: 'Moderation forms complete.' },
    { departmentId: khiCs.department.id, criterionCode: 'CR-04', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Lab software renewals in progress.' },
    { departmentId: khiCs.department.id, criterionCode: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'FYP rubrics under revision.' },
    // KHI BBA (75%)
    { departmentId: khiBba.department.id, criterionCode: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'NBEAC aligned syllabi.' },
    { departmentId: khiBba.department.id, criterionCode: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Verified.' },
    { departmentId: khiBba.department.id, criterionCode: 'CR-03', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Minor gaps in MBA rubrics.' },
    { departmentId: khiBba.department.id, criterionCode: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    // LHR CS (85%)
    { departmentId: lhrCs.department.id, criterionCode: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'BS-CS folders complete.' },
    { departmentId: lhrCs.department.id, criterionCode: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    { departmentId: lhrCs.department.id, criterionCode: 'CR-03', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    { departmentId: lhrCs.department.id, criterionCode: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    { departmentId: lhrCs.department.id, criterionCode: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Awaiting IAB sign-off.' },
  ];

  for (const r of ratingsSeed) {
    const criterionId = criteriaByCode[r.criterionCode].id;
    await prisma.criterionRating.upsert({
      where: {
        cycleId_departmentId_criterionId: {
          cycleId: cycle.id,
          departmentId: r.departmentId,
          criterionId,
        },
      },
      update: { rating: r.rating, remarks: r.remarks },
      create: {
        cycleId: cycle.id,
        departmentId: r.departmentId,
        criterionId,
        auditorId: auditor.id,
        rating: r.rating,
        remarks: r.remarks,
      },
    });
  }

  // 8. Observations tagged with specific programId + 1 Overdue CAP
  const existingObsCount = await prisma.observation.count({
    where: { cycleId: cycle.id },
  });

  if (existingObsCount === 0) {
    const pastTargetDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

    const obs1 = await prisma.observation.create({
      data: {
        cycleId: cycle.id,
        departmentId: e8Cs.department.id,
        programId: e8Cs.programs['BS-AI'].id,
        criterionId: criteriaByCode['CR-03'].id,
        auditorId: auditor.id,
        severity: ObservationSeverity.MAJOR_NC,
        title: 'Missing Exam Paper Moderation Forms in BS-AI Core Courses',
        description:
          'Pre-examination moderation signatures and Bloom taxonomy mapping were missing in 3 BS-AI core course folders (AI-301, AI-304, AI-402).',
        status: ObservationStatus.CAP_SUBMITTED,
      },
    });

    await prisma.correctiveActionPlan.create({
      data: {
        observationId: obs1.id,
        submittedById: focalCs.id,
        rootCause:
          'New BS-AI faculty members were not onboarded onto the departmental pre-exam moderation checklist.',
        correctiveAction:
          'Conducted moderation audit for all BS-AI courses and instituted mandatory HOD sign-off 7 days before exams.',
        responsiblePerson: 'Dr. Bilal Ahmed (Program Coordinator, BS-AI)',
        targetDate: pastTargetDate, // Overdue CAP!
        status: CapStatus.SUBMITTED,
        revisionCount: 1,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auditor.id,
        action: 'OBSERVATION_CREATED',
        entityType: 'Observation',
        entityId: obs1.id,
        metadata: {
          criterionCode: 'CR-03',
          programCode: 'BS-AI',
          severity: ObservationSeverity.MAJOR_NC,
        },
      },
    });

    const obs2 = await prisma.observation.create({
      data: {
        cycleId: cycle.id,
        departmentId: e8Cs.department.id,
        programId: e8Cs.programs['BS-CS'].id,
        criterionId: criteriaByCode['CR-05'].id,
        auditorId: auditor.id,
        severity: ObservationSeverity.MINOR_NC,
        title: 'IAB Meeting Minutes Pending Formal Dean Approval (BS-CS)',
        description:
          'Industrial Advisory Board recommendations for BS-CS curriculum updates were recorded but lacked formal Dean endorsement.',
        status: ObservationStatus.OPEN,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auditor.id,
        action: 'OBSERVATION_CREATED',
        entityType: 'Observation',
        entityId: obs2.id,
        metadata: {
          criterionCode: 'CR-05',
          programCode: 'BS-CS',
          severity: ObservationSeverity.MINOR_NC,
        },
      },
    });

    const obs3 = await prisma.observation.create({
      data: {
        cycleId: cycle.id,
        departmentId: e8Bba.department.id,
        programId: e8Bba.programs['BBA'].id,
        criterionId: criteriaByCode['CR-05'].id,
        auditorId: auditor.id,
        severity: ObservationSeverity.MAJOR_NC,
        title: 'No Industrial Advisory Board Session Held for BBA Program',
        description:
          'No documented IAB engagement was recorded during the preceding academic year for NBEAC compliance.',
        status: ObservationStatus.OPEN,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auditor.id,
        action: 'OBSERVATION_CREATED',
        entityType: 'Observation',
        entityId: obs3.id,
        metadata: {
          criterionCode: 'CR-05',
          programCode: 'BBA',
          severity: ObservationSeverity.MAJOR_NC,
        },
      },
    });
  }

  console.log('Multi-campus seed completed successfully.');
  console.log('Campuses seeded:', CAMPUSES.length);
  console.log('Demo accounts (Password123!):');
  console.log('  - rector@bu-qa.edu.pk (SUPER_ADMIN)');
  console.log('  - admin.isbe8@bu-qa.edu.pk (CAMPUS_ADMIN · ISB-E8)');
  console.log('  - admin.khi@bu-qa.edu.pk (CAMPUS_ADMIN · KHI)');
  console.log('  - auditor@bu-qa.edu.pk (AUDITOR · ISB-E8)');
  console.log('  - focal.cs@bu-qa.edu.pk (DEPT_FOCAL_PERSON · ISB-E8 CS)');
  console.log('  - focal.bba@bu-qa.edu.pk (DEPT_FOCAL_PERSON · ISB-E8 BBA)');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
