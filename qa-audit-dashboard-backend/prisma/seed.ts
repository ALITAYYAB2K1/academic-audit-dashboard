import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  CapStatus,
  CycleStatus,
  NotificationType,
  ObservationSeverity,
  ObservationStatus,
  PrismaClient,
  ProgramLevel,
  RatingSource,
  RatingValue,
  UserRole,
} from '../src/generated/prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

const CAMPUSES = [
  { code: 'ISB-E8', name: 'Islamabad E-8 Campus', city: 'Islamabad', type: 'CAMPUS' },
  { code: 'ISB-H11', name: 'Islamabad H-11 Campus', city: 'Islamabad', type: 'CAMPUS' },
  { code: 'KHI', name: 'Karachi Campus', city: 'Karachi', type: 'CAMPUS' },
  { code: 'LHR', name: 'Lahore Campus', city: 'Lahore', type: 'CAMPUS' },
  { code: 'HS-ISB', name: 'Health Sciences Campus Islamabad', city: 'Islamabad', type: 'CAMPUS' },
  { code: 'HS-KHI', name: 'Health Sciences Campus Karachi', city: 'Karachi', type: 'CAMPUS' },
  { code: 'IPP-KHI', name: 'Institute of Professional Psychology Karachi', city: 'Karachi', type: 'INSTITUTE' },
  { code: 'FIN-SCH', name: 'Finishing School', city: 'Islamabad', type: 'SCHOOL' },
  { code: 'NSH', name: 'National School of Hydrography', city: 'Karachi', type: 'SCHOOL' },
  { code: 'NCMPR', name: 'National Centre for Maritime Policy Research', city: 'Karachi', type: 'INSTITUTE' },
  { code: 'ODL', name: 'Open & Distance Learning Directorate', city: 'Islamabad', type: 'INSTITUTE' },
  { code: 'PNNC', name: 'PN Nursing College', city: 'Karachi', type: 'SCHOOL' },
  { code: 'PNSL', name: 'PN School of Logistics', city: 'Karachi', type: 'SCHOOL' },
  { code: 'SUM', name: 'School for Underwater Medicine', city: 'Karachi', type: 'SCHOOL' },
];

const TEMPLATES_SEED = [
  {
    code: 'HEC-MOCK',
    name: 'HEC Internal Mock Audit Standard',
    accreditationBody: 'HEC',
    description:
      'University-wide HEC Quality Enhancement Cell (QEC) readiness standard covering curriculum, faculty, assessment integrity, infrastructure, and CQI.',
    items: [
      {
        code: 'CR-01',
        category: 'Curriculum & OBE',
        title: 'Course Files & CLO-PLO Mapping',
        description:
          'Complete course folders including syllabus, attendance, assessments, and verified CLO-to-PLO attainment mapping.',
        weight: 3,
        sortOrder: 1,
      },
      {
        code: 'CR-02',
        category: 'Faculty Governance',
        title: 'Faculty Qualification & Student-Faculty Ratio',
        description:
          'Verified PhD/MS faculty dossier meeting HEC/accreditation ratio thresholds and specialization alignment.',
        weight: 3,
        sortOrder: 2,
      },
      {
        code: 'CR-03',
        category: 'Assessment Integrity',
        title: 'Exam Paper Moderation & Grading Rubrics',
        description:
          'Signed pre-exam moderation forms, Bloom taxonomy alignment, and standardized rubrics for midterms/finals.',
        weight: 2,
        sortOrder: 3,
      },
      {
        code: 'CR-04',
        category: 'Infrastructure & Labs',
        title: 'Computing Labs, Safety & Library Holdings',
        description:
          'Updated lab equipment inventory, licensed software compliance, safety checklists, and digital library access.',
        weight: 1,
        sortOrder: 4,
      },
      {
        code: 'CR-05',
        category: 'Continuous Quality Improvement',
        title: 'FYP Evaluation & Industrial Advisory Board (IAB)',
        description:
          'Minutes of IAB meetings, external examiner FYP evaluations, and documented CQI closure loops.',
        weight: 2,
        sortOrder: 5,
      },
      {
        code: 'CR-06',
        category: 'Student Support & Advisement',
        title: 'Academic Advising, Course Feedback & Alumni Survey',
        description:
          'Documented faculty advising logs, HEC QEC course evaluation response rates >= 75%, and alumni survey analysis.',
        weight: 1,
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'NCEAC-2026',
    name: 'NCEAC Computing Accreditation Rubric',
    accreditationBody: 'NCEAC',
    description:
      'National Computing Education Accreditation Council checklist for BS-CS, BS-SE, BS-IT, and BS-AI degree programs.',
    items: [
      {
        code: 'NC-01',
        category: 'Program Objectives',
        title: 'PEO-PLO Alignment & Computing Core Credit Hours',
        description:
          'Verified 130+ credit hour computing scheme matching NCEAC 2023/2026 curriculum guidelines.',
        weight: 3,
        sortOrder: 1,
      },
      {
        code: 'NC-02',
        category: 'Faculty Strength',
        title: 'Dedicated Computing Faculty & PhD Ratio',
        description:
          'Minimum full-time computing faculty with relevant PhD/MS degrees and balanced teaching load.',
        weight: 3,
        sortOrder: 2,
      },
      {
        code: 'NC-03',
        category: 'Course Folders',
        title: 'Complete Course Folders & Weekly Lab Manuals',
        description:
          'Standardized course folders with lab manuals, best/average/worst student samples, and CLO attainment.',
        weight: 2,
        sortOrder: 3,
      },
      {
        code: 'NC-04',
        category: 'Computing Infrastructure',
        title: 'Dedicated Labs, Workstation Ratio & Cloud Credits',
        description:
          'Adequate workstation-to-student ratio, licensed IDEs/compilers, and AI/GPU compute access.',
        weight: 2,
        sortOrder: 4,
      },
      {
        code: 'NC-05',
        category: 'FYP Governance',
        title: 'Capstone FYP Complexity & Software Artifacts',
        description:
          'Complex computing problem rubrics, SRS/SDS documentation, and external industry juror evaluation.',
        weight: 2,
        sortOrder: 5,
      },
      {
        code: 'NC-06',
        category: 'CQI & Industry',
        title: 'IAB Review & Continuous Curriculum Improvement',
        description:
          'Annual Industrial Advisory Board minutes and documented CQI actions implemented in subsequent terms.',
        weight: 1,
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'NBEAC-2026',
    name: 'NBEAC Business Accreditation Standard',
    accreditationBody: 'NBEAC',
    description:
      'National Business Education Accreditation Council quality assurance standard for BBA and MBA programs.',
    items: [
      {
        code: 'NB-01',
        category: 'Strategic Management',
        title: 'Business School Mission & Strategic Plan Alignment',
        description:
          'Documented alignment of BBA/MBA learning goals with institutional mission and market needs.',
        weight: 2,
        sortOrder: 1,
      },
      {
        code: 'NB-02',
        category: 'Curriculum & Case Method',
        title: 'Case-Based Pedagogy & Internship Governance',
        description:
          'Integration of local/international business cases and structured 6-week corporate internship assessments.',
        weight: 3,
        sortOrder: 2,
      },
      {
        code: 'NB-03',
        category: 'Faculty & Research',
        title: 'Business Faculty Qualifications & Impact Research',
        description:
          'HEC-recognized publications, case writing output, and permanent-to-visiting faculty ratio.',
        weight: 3,
        sortOrder: 3,
      },
      {
        code: 'NB-04',
        category: 'Corporate Linkages',
        title: 'Corporate Advisory Council & Placement Cell',
        description:
          'Active employer feedback surveys, career placement tracking, and industry mentorship records.',
        weight: 2,
        sortOrder: 4,
      },
      {
        code: 'NB-05',
        category: 'Resources',
        title: 'Financial Databases, Case Rooms & Library Access',
        description:
          'Subscription to business databases, modern seminar/case rooms, and student support facilities.',
        weight: 1,
        sortOrder: 5,
      },
    ],
  },
  {
    code: 'PEC-2026',
    name: 'PEC Washington Accord OBE Standard',
    accreditationBody: 'PEC',
    description:
      'Pakistan Engineering Council Outcome-Based Education (OBE) readiness rubric for BEE and engineering programs.',
    items: [
      {
        code: 'PE-01',
        category: 'OBE Framework',
        title: '12 Graduate Attributes (PLOs) & Complex Engineering Problems',
        description:
          'Explicit mapping of all 12 PEC PLOs and WP1–WP7 Complex Engineering Problem attributes.',
        weight: 3,
        sortOrder: 1,
      },
      {
        code: 'PE-02',
        category: 'Cohort Attainment',
        title: 'Direct & Indirect PLO Attainment & CQI Closure',
        description:
          'Cohort-level PLO attainment dashboards with documented remedial actions for cohorts below KPI threshold.',
        weight: 3,
        sortOrder: 2,
      },
      {
        code: 'PE-03',
        category: 'Engineering Faculty',
        title: 'PEC Registered Faculty & Lab Engineers Ratio',
        description:
          'Valid PEC registration numbers for engineering faculty and dedicated lab engineers per lab.',
        weight: 2,
        sortOrder: 3,
      },
      {
        code: 'PE-04',
        category: 'Engineering Labs',
        title: 'Open-Ended Labs, Calibration & Safety Protocols',
        description:
          'Calibrated lab instruments, open-ended lab rubrics, and posted electrical/workshop safety SOPs.',
        weight: 2,
        sortOrder: 4,
      },
      {
        code: 'PE-05',
        category: 'Capstone Design',
        title: 'Final Year Design Project (FYDP) Sustainability & Ethics',
        description:
          'Assessment of societal, environmental, and ethical impact in engineering capstone projects.',
        weight: 1,
        sortOrder: 5,
      },
    ],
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
  console.log('Seeding Full QEC Multi-Campus Bahria University Portal DB...');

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

  // 2. Seed Departments & Degree Programs across ISB-E8, ISB-H11, KHI, LHR
  const e8Cs = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'CS',
    name: 'Department of Computer Science',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      { code: 'BS-CS', name: 'BS Computer Science', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'BS-IT', name: 'BS Information Technology', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'BS-AI', name: 'BS Artificial Intelligence', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'MS-CS', name: 'MS Computer Science', level: ProgramLevel.GRADUATE, accreditationBody: 'HEC' },
    ],
  });

  const e8Se = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'SE',
    name: 'Department of Software Engineering',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      { code: 'BS-SE', name: 'BS Software Engineering', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'MS-SE', name: 'MS Software Engineering', level: ProgramLevel.GRADUATE, accreditationBody: 'NCEAC' },
    ],
  });

  const e8Bba = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'BBA',
    name: 'Department of Management Sciences',
    faculty: 'Bahria Business School',
    programs: [
      { code: 'BBA', name: 'Bachelor of Business Administration', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NBEAC' },
      { code: 'MBA', name: 'Master of Business Administration', level: ProgramLevel.GRADUATE, accreditationBody: 'NBEAC' },
    ],
  });

  const e8Law = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'LAW',
    name: 'Department of Law',
    faculty: 'School of Law',
    programs: [
      { code: 'LLB', name: 'Bachelor of Laws (LLB 5-Year)', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'PBC' },
    ],
  });

  await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'MEDIA',
    name: 'Department of Media Studies',
    faculty: 'School of Humanities & Social Sciences',
    programs: [
      { code: 'BS-MEDIA', name: 'BS Media Studies', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'HEC' },
    ],
  });

  const e8Ee = await upsertDepartmentWithPrograms(isbE8.id, {
    code: 'EE',
    name: 'Department of Electrical Engineering',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      { code: 'BEE', name: 'BE Electrical Engineering', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'PEC' },
    ],
  });

  await upsertDepartmentWithPrograms(isbH11.id, {
    code: 'CS',
    name: 'Department of Computer Science (H-11)',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      { code: 'BS-CS', name: 'BS Computer Science', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'BS-AI', name: 'BS Artificial Intelligence', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
    ],
  });

  await upsertDepartmentWithPrograms(isbH11.id, {
    code: 'BBA',
    name: 'Department of Management Sciences (H-11)',
    faculty: 'Bahria Business School',
    programs: [
      { code: 'BBA', name: 'Bachelor of Business Administration', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NBEAC' },
    ],
  });

  const khiCs = await upsertDepartmentWithPrograms(khi.id, {
    code: 'CS',
    name: 'Department of Computer Science (Karachi)',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      { code: 'BS-CS', name: 'BS Computer Science', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'BS-AI', name: 'BS Artificial Intelligence', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
    ],
  });

  const khiBba = await upsertDepartmentWithPrograms(khi.id, {
    code: 'BBA',
    name: 'Department of Management Sciences (Karachi)',
    faculty: 'Bahria Business School',
    programs: [
      { code: 'BBA', name: 'Bachelor of Business Administration', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NBEAC' },
    ],
  });

  await upsertDepartmentWithPrograms(khi.id, {
    code: 'LAW',
    name: 'Department of Law (Karachi)',
    faculty: 'School of Law',
    programs: [
      { code: 'LLB', name: 'Bachelor of Laws (LLB 5-Year)', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'PBC' },
    ],
  });

  const lhrCs = await upsertDepartmentWithPrograms(lhr.id, {
    code: 'CS',
    name: 'Department of Computer Science (Lahore)',
    faculty: 'School of Engineering & Applied Sciences',
    programs: [
      { code: 'BS-CS', name: 'BS Computer Science', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
      { code: 'BS-IT', name: 'BS Information Technology', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NCEAC' },
    ],
  });

  await upsertDepartmentWithPrograms(lhr.id, {
    code: 'BBA',
    name: 'Department of Management Sciences (Lahore)',
    faculty: 'Bahria Business School',
    programs: [
      { code: 'BBA', name: 'Bachelor of Business Administration', level: ProgramLevel.UNDERGRADUATE, accreditationBody: 'NBEAC' },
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

  const adminE8 = await prisma.user.upsert({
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
      departmentId: e8Ee.department.id, // Home dept EE -> no conflict with CS/SE/BBA/LAW
    },
    create: {
      email: 'auditor@bu-qa.edu.pk',
      passwordHash,
      fullName: 'Prof. Ayesha Siddiqui (Lead Auditor)',
      role: UserRole.AUDITOR,
      campusId: isbE8.id,
      departmentId: e8Ee.department.id,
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

  const focalBba = await prisma.user.upsert({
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

  // 4. Seed 4 Reusable Weighted Checklist Templates
  for (const tpl of TEMPLATES_SEED) {
    const template = await prisma.checklistTemplate.upsert({
      where: { code: tpl.code },
      update: {
        name: tpl.name,
        accreditationBody: tpl.accreditationBody,
        description: tpl.description,
        isSystem: true,
      },
      create: {
        code: tpl.code,
        name: tpl.name,
        accreditationBody: tpl.accreditationBody,
        description: tpl.description,
        isSystem: true,
        createdById: rector.id,
      },
    });

    for (const item of tpl.items) {
      await prisma.templateCriterion.upsert({
        where: {
          templateId_code: { templateId: template.id, code: item.code },
        },
        update: {
          category: item.category,
          title: item.title,
          description: item.description,
          weight: item.weight,
          sortOrder: item.sortOrder,
        },
        create: {
          templateId: template.id,
          ...item,
        },
      });
    }
  }

  // 5. Cycle 1 (Historical COMPLETED): Spring 2026 Internal Mock Audit
  const existingSpring = await prisma.auditCycle.findFirst({
    where: { academicTerm: 'Spring-2026' },
  });

  const springCycle =
    existingSpring ??
    (await prisma.auditCycle.create({
      data: {
        title: 'Spring 2026 Internal Mock Audit',
        academicTerm: 'Spring-2026',
        startDate: new Date('2026-02-01T00:00:00.000Z'),
        endDate: new Date('2026-05-30T23:59:59.000Z'),
        status: CycleStatus.COMPLETED,
        campusId: null,
        createdById: rector.id,
      },
    }));

  const hecItems = TEMPLATES_SEED[0].items;
  const springCriteria: Record<string, string> = {};
  for (const item of hecItems) {
    const c = await prisma.criterion.upsert({
      where: { cycleId_code: { cycleId: springCycle.id, code: item.code } },
      update: { weight: item.weight, sortOrder: item.sortOrder },
      create: { cycleId: springCycle.id, ...item },
    });
    springCriteria[item.code] = c.id;
  }

  // Historical Spring 2026 ratings (CS ~62.5%, SE ~54.2%, EE ~79.2%, BBA ~70.8%)
  const springRatings: { deptId: string; code: string; rating: RatingValue }[] = [
    // CS (~62.5% weighted: (3*1 + 3*0.5 + 2*0 + 1*1 + 2*0.5 + 1*1) / 12 = 7.5/12 = 62.5%)
    { deptId: e8Cs.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT },
    { deptId: e8Cs.department.id, code: 'CR-02', rating: RatingValue.PARTIALLY_COMPLIANT },
    { deptId: e8Cs.department.id, code: 'CR-03', rating: RatingValue.NON_COMPLIANT },
    { deptId: e8Cs.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT },
    { deptId: e8Cs.department.id, code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT },
    { deptId: e8Cs.department.id, code: 'CR-06', rating: RatingValue.COMPLIANT },
    // SE (~54.2% weighted: (3*0.5 + 3*1 + 2*0 + 1*1 + 2*0 + 1*1) / 12 = 6.5/12 = 54.17%)
    { deptId: e8Se.department.id, code: 'CR-01', rating: RatingValue.PARTIALLY_COMPLIANT },
    { deptId: e8Se.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT },
    { deptId: e8Se.department.id, code: 'CR-03', rating: RatingValue.NON_COMPLIANT },
    { deptId: e8Se.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT },
    { deptId: e8Se.department.id, code: 'CR-05', rating: RatingValue.NON_COMPLIANT },
    { deptId: e8Se.department.id, code: 'CR-06', rating: RatingValue.COMPLIANT },
    // EE (~79.2% weighted: 9.5/12 = 79.17%)
    { deptId: e8Ee.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT },
    { deptId: e8Ee.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT },
    { deptId: e8Ee.department.id, code: 'CR-03', rating: RatingValue.PARTIALLY_COMPLIANT },
    { deptId: e8Ee.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT },
    { deptId: e8Ee.department.id, code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT },
    { deptId: e8Ee.department.id, code: 'CR-06', rating: RatingValue.PARTIALLY_COMPLIANT },
    // BBA (~70.8% weighted: 8.5/12 = 70.83%)
    { deptId: e8Bba.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT },
    { deptId: e8Bba.department.id, code: 'CR-02', rating: RatingValue.PARTIALLY_COMPLIANT },
    { deptId: e8Bba.department.id, code: 'CR-03', rating: RatingValue.COMPLIANT },
    { deptId: e8Bba.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT },
    { deptId: e8Bba.department.id, code: 'CR-05', rating: RatingValue.NON_COMPLIANT },
    { deptId: e8Bba.department.id, code: 'CR-06', rating: RatingValue.COMPLIANT },
  ];

  for (const sr of springRatings) {
    await prisma.criterionRating.upsert({
      where: {
        cycleId_departmentId_criterionId_source: {
          cycleId: springCycle.id,
          departmentId: sr.deptId,
          criterionId: springCriteria[sr.code],
          source: RatingSource.AUDITOR_RATING,
        },
      },
      update: { rating: sr.rating },
      create: {
        cycleId: springCycle.id,
        departmentId: sr.deptId,
        criterionId: springCriteria[sr.code],
        ratedById: auditor.id,
        source: RatingSource.AUDITOR_RATING,
        rating: sr.rating,
        remarks: 'Historical Spring 2026 baseline rating.',
      },
    });
  }

  // 6. Cycle 2 (ACTIVE): Fall 2026 Pre-Accreditation Mock Audit
  const existingFall = await prisma.auditCycle.findFirst({
    where: {
      OR: [
        { academicTerm: 'Fall-2026' },
        { title: 'Fall 2026 Pre-Accreditation Mock Audit' },
      ],
    },
  });

  const fallCycle = existingFall
    ? await prisma.auditCycle.update({
        where: { id: existingFall.id },
        data: { academicTerm: 'Fall-2026', status: CycleStatus.ACTIVE },
      })
    : await prisma.auditCycle.create({
        data: {
          title: 'Fall 2026 Pre-Accreditation Mock Audit',
          academicTerm: 'Fall-2026',
          startDate: new Date('2026-09-01T00:00:00.000Z'),
          endDate: new Date('2026-12-31T23:59:59.000Z'),
          status: CycleStatus.ACTIVE,
          campusId: null,
          createdById: rector.id,
        },
      });

  const fallCriteria: Record<string, string> = {};
  for (const item of hecItems) {
    const c = await prisma.criterion.upsert({
      where: { cycleId_code: { cycleId: fallCycle.id, code: item.code } },
      update: {
        category: item.category,
        title: item.title,
        description: item.description,
        weight: item.weight,
        sortOrder: item.sortOrder,
      },
      create: { cycleId: fallCycle.id, ...item },
    });
    fallCriteria[item.code] = c.id;
  }

  // Assignments across E-8 & KHI
  for (const deptId of [
    e8Cs.department.id,
    e8Se.department.id,
    e8Bba.department.id,
    e8Law.department.id,
    khiCs.department.id,
  ]) {
    await prisma.auditAssignment.upsert({
      where: {
        cycleId_departmentId_auditorId: {
          cycleId: fallCycle.id,
          departmentId: deptId,
          auditorId: auditor.id,
        },
      },
      update: {},
      create: {
        cycleId: fallCycle.id,
        departmentId: deptId,
        auditorId: auditor.id,
      },
    });
  }

  // Dual Ratings: AUDITOR_RATING + SELF_ASSESSMENT (showing Readiness Gap!)
  const fallAuditorRatings: {
    deptId: string;
    code: string;
    rating: RatingValue;
    remarks: string;
  }[] = [
    // ISB-E8 CS (70.8% weighted: (3*1 + 3*1 + 2*0 + 1*1 + 2*0.5 + 1*0.5)/12 = 8.5/12 = 70.83%)
    { deptId: e8Cs.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'BS-CS and BS-IT course folders complete.' },
    { deptId: e8Cs.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Faculty ratio meets NCEAC criteria.' },
    { deptId: e8Cs.department.id, code: 'CR-03', rating: RatingValue.NON_COMPLIANT, remarks: 'BS-AI moderation sheets missing for 3 courses.' },
    { deptId: e8Cs.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'AI & GPU labs well documented.' },
    { deptId: e8Cs.department.id, code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'IAB minutes pending dean sign-off.' },
    { deptId: e8Cs.department.id, code: 'CR-06', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Course feedback at 68% response rate.' },
    // ISB-E8 SE (87.5% weighted)
    { deptId: e8Se.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'Complete OBE alignment.' },
    { deptId: e8Se.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'All PhD dossiers verified.' },
    { deptId: e8Se.department.id, code: 'CR-03', rating: RatingValue.COMPLIANT, remarks: 'Moderation signed prior to exams.' },
    { deptId: e8Se.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'SE labs fully compliant.' },
    { deptId: e8Se.department.id, code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'CQI closure report partially updated.' },
    { deptId: e8Se.department.id, code: 'CR-06', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Alumni survey pending.' },
    // ISB-E8 BBA (62.5% weighted)
    { deptId: e8Bba.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'BBA outlines updated.' },
    { deptId: e8Bba.department.id, code: 'CR-02', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Visiting faculty dossiers incomplete.' },
    { deptId: e8Bba.department.id, code: 'CR-03', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Rubrics missing for elective courses.' },
    { deptId: e8Bba.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Case room verified.' },
    { deptId: e8Bba.department.id, code: 'CR-05', rating: RatingValue.NON_COMPLIANT, remarks: 'No IAB meeting held in last 12 months.' },
    { deptId: e8Bba.department.id, code: 'CR-06', rating: RatingValue.COMPLIANT, remarks: 'Advising logs complete.' },
    // KHI CS (83.3% weighted)
    { deptId: khiCs.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'Course folders verified.' },
    { deptId: khiCs.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Faculty ratio compliant.' },
    { deptId: khiCs.department.id, code: 'CR-03', rating: RatingValue.COMPLIANT, remarks: 'Moderation forms complete.' },
    { deptId: khiCs.department.id, code: 'CR-04', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Software renewals in progress.' },
    { deptId: khiCs.department.id, code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'FYP rubrics under revision.' },
    { deptId: khiCs.department.id, code: 'CR-06', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Alumni survey in progress.' },
    // KHI BBA (75%)
    { deptId: khiBba.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'NBEAC aligned.' },
    { deptId: khiBba.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Verified.' },
    { deptId: khiBba.department.id, code: 'CR-03', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Minor rubric gaps.' },
    { deptId: khiBba.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    // LHR CS (87.5%)
    { deptId: lhrCs.department.id, code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'Complete.' },
    { deptId: lhrCs.department.id, code: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    { deptId: lhrCs.department.id, code: 'CR-03', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    { deptId: lhrCs.department.id, code: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Compliant.' },
    { deptId: lhrCs.department.id, code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Awaiting IAB sign-off.' },
  ];

  for (const r of fallAuditorRatings) {
    await prisma.criterionRating.upsert({
      where: {
        cycleId_departmentId_criterionId_source: {
          cycleId: fallCycle.id,
          departmentId: r.deptId,
          criterionId: fallCriteria[r.code],
          source: RatingSource.AUDITOR_RATING,
        },
      },
      update: { rating: r.rating, remarks: r.remarks },
      create: {
        cycleId: fallCycle.id,
        departmentId: r.deptId,
        criterionId: fallCriteria[r.code],
        ratedById: auditor.id,
        source: RatingSource.AUDITOR_RATING,
        rating: r.rating,
        remarks: r.remarks,
      },
    });
  }

  // Self-Assessment Ratings for ISB-E8 CS (~87.5% vs Auditor ~70.8% -> clear Readiness Gap!)
  const csSelfRatings: { code: string; rating: RatingValue; remarks: string }[] = [
    { code: 'CR-01', rating: RatingValue.COMPLIANT, remarks: 'All folders uploaded to portal.' },
    { code: 'CR-02', rating: RatingValue.COMPLIANT, remarks: 'PhD ratio verified internally.' },
    { code: 'CR-03', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Most moderation forms signed; 2 pending.' },
    { code: 'CR-04', rating: RatingValue.COMPLIANT, remarks: 'Labs audited internally.' },
    { code: 'CR-05', rating: RatingValue.COMPLIANT, remarks: 'IAB session held in Oct 2026.' },
    { code: 'CR-06', rating: RatingValue.PARTIALLY_COMPLIANT, remarks: 'Course feedback closing next week.' },
  ];

  for (const sr of csSelfRatings) {
    await prisma.criterionRating.upsert({
      where: {
        cycleId_departmentId_criterionId_source: {
          cycleId: fallCycle.id,
          departmentId: e8Cs.department.id,
          criterionId: fallCriteria[sr.code],
          source: RatingSource.SELF_ASSESSMENT,
        },
      },
      update: { rating: sr.rating, remarks: sr.remarks },
      create: {
        cycleId: fallCycle.id,
        departmentId: e8Cs.department.id,
        criterionId: fallCriteria[sr.code],
        ratedById: focalCs.id,
        source: RatingSource.SELF_ASSESSMENT,
        rating: sr.rating,
        remarks: sr.remarks,
      },
    });
  }

  // Self-Assessment Ratings for ISB-E8 BBA (~83.3% vs Auditor ~62.5%)
  const bbaSelfRatings: { code: string; rating: RatingValue }[] = [
    { code: 'CR-01', rating: RatingValue.COMPLIANT },
    { code: 'CR-02', rating: RatingValue.COMPLIANT },
    { code: 'CR-03', rating: RatingValue.COMPLIANT },
    { code: 'CR-04', rating: RatingValue.COMPLIANT },
    { code: 'CR-05', rating: RatingValue.PARTIALLY_COMPLIANT },
    { code: 'CR-06', rating: RatingValue.PARTIALLY_COMPLIANT },
  ];

  for (const sr of bbaSelfRatings) {
    await prisma.criterionRating.upsert({
      where: {
        cycleId_departmentId_criterionId_source: {
          cycleId: fallCycle.id,
          departmentId: e8Bba.department.id,
          criterionId: fallCriteria[sr.code],
          source: RatingSource.SELF_ASSESSMENT,
        },
      },
      update: { rating: sr.rating },
      create: {
        cycleId: fallCycle.id,
        departmentId: e8Bba.department.id,
        criterionId: fallCriteria[sr.code],
        ratedById: focalBba.id,
        source: RatingSource.SELF_ASSESSMENT,
        rating: sr.rating,
        remarks: 'Department self-assessment readiness check.',
      },
    });
  }

  // 7. Seed Observations & 1 Overdue Major NC CAP (> 7 days overdue)
  const existingObsCount = await prisma.observation.count({
    where: { cycleId: fallCycle.id },
  });

  if (existingObsCount === 0) {
    const overdueDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

    const obs1 = await prisma.observation.create({
      data: {
        cycleId: fallCycle.id,
        departmentId: e8Cs.department.id,
        programId: e8Cs.programs['BS-AI'].id,
        criterionId: fallCriteria['CR-03'],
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
        targetDate: overdueDate,
        status: CapStatus.SUBMITTED,
        revisionCount: 1,
        escalatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.observation.create({
      data: {
        cycleId: fallCycle.id,
        departmentId: e8Cs.department.id,
        programId: e8Cs.programs['BS-CS'].id,
        criterionId: fallCriteria['CR-05'],
        auditorId: auditor.id,
        severity: ObservationSeverity.MINOR_NC,
        title: 'IAB Meeting Minutes Pending Formal Dean Approval (BS-CS)',
        description:
          'Industrial Advisory Board recommendations for BS-CS curriculum updates lacked formal Dean endorsement.',
        status: ObservationStatus.OPEN,
      },
    });

    await prisma.observation.create({
      data: {
        cycleId: fallCycle.id,
        departmentId: e8Bba.department.id,
        programId: e8Bba.programs['BBA'].id,
        criterionId: fallCriteria['CR-05'],
        auditorId: auditor.id,
        severity: ObservationSeverity.MAJOR_NC,
        title: 'No Industrial Advisory Board Session Held for BBA Program',
        description:
          'No documented IAB engagement was recorded during the preceding academic year for NBEAC compliance.',
        status: ObservationStatus.OPEN,
      },
    });
  }

  // 8. Seed 3 Initial Notifications for Demo Users (idempotent)
  const existingNotifs = await prisma.notification.count();
  if (existingNotifs === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: rector.id,
          type: NotificationType.CAP_OVERDUE_ESCALATED,
          title: 'Overdue Major NC Escalated (ISB-E8 · CS)',
          message:
            'BS-AI exam paper moderation CAP is 10 days past target date and has been escalated to Head Office QA.',
          entityType: 'AuditCycle',
          entityId: fallCycle.id,
        },
        {
          userId: adminE8.id,
          type: NotificationType.CAP_OVERDUE_ESCALATED,
          title: 'Campus Action Required: CS Major NC Overdue',
          message:
            'Department of Computer Science (BS-AI) CAP requires immediate auditor verification closure.',
          entityType: 'AuditCycle',
          entityId: fallCycle.id,
        },
        {
          userId: focalCs.id,
          type: NotificationType.OBSERVATION_LOGGED,
          title: 'New Minor NC Logged on CR-05 (BS-CS)',
          message:
            'Prof. Ayesha Siddiqui logged a Minor NC regarding IAB meeting minutes approval. Submit CAP before cycle close.',
          entityType: 'AuditCycle',
          entityId: fallCycle.id,
        },
      ],
    });
  }

  console.log('Full QEC Platform seed completed successfully!');
  console.log('  Campuses: 14 | Templates: 4 | Cycles: 2 (Spring-2026 COMPLETED, Fall-2026 ACTIVE)');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
