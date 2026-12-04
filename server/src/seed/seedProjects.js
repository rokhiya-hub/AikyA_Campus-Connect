require("dotenv").config();
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { assertSeedSafety } = require("./safety");

const Department = require("../models/Department");
const Faculty = require("../models/Faculty");
const AcademicYear = require("../models/AcademicYear");
const Semester = require("../models/Semester");
const ClassSection = require("../models/ClassSection");
const Student = require("../models/Student");
const Subject = require("../models/Subject");
const SubjectAssignment = require("../models/SubjectAssignment");
const ProblemStatement = require("../models/ProblemStatement");
const ReviewConfig = require("../models/ReviewConfig");
const { DEFAULT_REVIEW_BLUEPRINTS } = require("../services/projects/evaluationService");

const FIRST_NAMES = [
  "Aarav", "Ananya", "Aditya", "Bhavana", "Charan", "Divya", "Eshwar", "Gowri",
  "Harsha", "Ishita", "Jayanth", "Karthik", "Keerthana", "Lavanya", "Manoj", "Meghana",
  "Nikhil", "Niharika", "Pranav", "Pooja", "Rahul", "Roshni", "Sai Teja", "Sneha",
  "Surya", "Tanvi", "Uday", "Vaishnavi", "Varun", "Yamini",
];
const LAST_NAMES = [
  "Sharma", "Reddy", "Varma", "Nair", "Rao", "Kumar", "Devi", "Prasad",
  "Naidu", "Chaitanya", "Goud", "Kiran", "Raju", "Murthy", "Sastry", "Patel",
];

function studentName(index, explicitName) {
  if (explicitName) return explicitName;
  const f = FIRST_NAMES[index % FIRST_NAMES.length];
  const l = LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length];
  return `${f} ${l}`;
}

async function upsertByFilter(Model, filter, doc) {
  await Model.updateOne(filter, { $setOnInsert: doc }, { upsert: true, runValidators: true });
  return Model.findOne(filter);
}

function problemBlueprintsFor(subjectName, code) {
  const topics = [
    ["Smart Campus Anomaly & Load Predictor", "Build an intelligent pipeline to detect anomalies and predict campus metrics.", ["Python", "Scikit-learn", "FastAPI"]],
    ["Automated Attendance & Engagement Tracker", "Design a modular system to process academic logs and compute attendance analytics.", ["Python", "OpenCV", "React"]],
    ["Intelligent Resource Allocation Planner", "Optimize classroom, lab equipment, and faculty timetable allocation using data-driven rules.", ["Python", "Pandas", "PostgreSQL"]],
    ["Real-Time Campus Feedback Sentiment Engine", "Classify student and campus service feedback into actionable priority categories.", ["Python", "PyTorch", "Transformers"]],
    ["Predictive Lab Maintenance Scheduler", "Predict lab hardware calibration and maintenance needs before unexpected downtime.", ["Python", "XGBoost", "Node.js"]],
    ["Personalized Learning & Skill Gap Advisor", "Recommend targeted coursework and coding practice paths from student skill profiles.", ["React", "Node.js", "MongoDB"]],
    ["Campus Transit ETA & Route Optimizer", "Analyze bus stop timings and route delays to improve student commute reliability.", ["Python", "Leaflet", "Express"]],
    ["Energy Efficiency & Sustainability Monitor", "Aggregate block-level utility logs into daily sustainability and conservation dashboards.", ["React", "Charting", "Node.js"]],
    ["Draft Exploration: Cross-Department Research Hub", "Internal draft statement for upcoming semester collaborative research projects.", ["React", "TypeScript", "MongoDB"]],
  ];
  return topics.map(([title, summary, techs], idx) => ({
    title: `${code}: ${title}`,
    description: `${summary} Tailored for ${subjectName}.`,
    objectives: `1. Define clean problem boundaries for ${subjectName}. 2. Build and validate working modules. 3. Document benchmarks across Reviews 1–3.`,
    expectedOutcomes: `Working prototype, reproducible source repository, test suite, and complete review presentation.`,
    technologies: techs,
    instructions: `Follow team formation rules, commit weekly milestones before Review 2, and upload PDF/PPT deliverables.`,
    submissionDeadline: new Date(Date.UTC(2026, 11, 18 + idx, 12, 30, 0)),
    minTeamSize: 2,
    maxTeamSize: 4,
    status: idx < 8 ? "published" : "draft",
  }));
}

async function seedProjects() {
  const { reset } = assertSeedSafety();
  await connectDB({ directConnection: true });

  const localPassword = process.env.SEED_LOCAL_PASSWORD || crypto.randomBytes(9).toString("base64url");
  const passwordHash = await bcrypt.hash(localPassword, 10);

  const [aimlDept, aidsDept, itDept, cseDept] = await Promise.all([
    Department.findOne({ code: "AIML" }),
    Department.findOne({ code: "AI&DS" }),
    Department.findOne({ code: "IT" }),
    Department.findOne({ code: "CSE" }),
  ]);
  if (!aimlDept || !aidsDept || !itDept || !cseDept) {
    throw new Error("Seed base departments first with: node src/seed/seed.js --confirm-local");
  }

  const facultyEmails = [
    "magantivenkatesh@adityauniversity.in",
    "bollumanikyalarao@adityauniversity.in",
    "nallaakhila@adityauniversity.in",
    "kovvuribhargavi@adityauniversity.in",
    "alamandasophia@adityauniversity.in",
    "kaladigovindaraju@adityauniversity.in",
    "suneetharacharla@adityauniversity.in",
    "annemneedilakshmanarao@adityauniversity.in",
    "ivaranjaneyulu@adityauniversity.in",
    "pediredlasrilatha@adityauniversity.in",
    "tpabhakararao@adityauniversity.in",
    "rvsalalitha@adityauniversity.in",
    "vkvkamesh@adityauniversity.in",
  ];
  const facDocs = await Faculty.find({ email: { $in: facultyEmails } }).select("+passwordHash");
  const facByEmail = new Map(facDocs.map((f) => [f.email, f]));
  for (const email of facultyEmails) {
    const doc = facByEmail.get(email);
    if (!doc) throw new Error(`Missing seeded faculty ${email}. Run base seed first.`);
    if (!doc.passwordHash || reset) doc.passwordHash = passwordHash;
    if (email === "kovvuribhargavi@adityauniversity.in") {
      doc.isCoordinator = true;
      doc.coordinatorDepartmentIds = [aimlDept._id, aidsDept._id];
    }
    await doc.save();
  }

  const academicYear = await upsertByFilter(
    AcademicYear,
    { code: "AY-2026-27" },
    { name: "2026–2027", code: "AY-2026-27", startDate: "2026-07-01", endDate: "2027-05-31", isCurrent: true, status: "active" }
  );

  const semester = await upsertByFilter(
    Semester,
    { academicYearId: academicYear._id, number: 5 },
    { academicYearId: academicYear._id, name: "Semester 5 (Odd)", number: 5, startDate: "2026-07-15", endDate: "2026-12-20", isCurrent: true, status: "active" }
  );

  const coordinator = facByEmail.get("kovvuribhargavi@adityauniversity.in");
  const departmentSpecs = [
    {
      dept: aimlDept,
      program: "B.Tech AIML",
      branchRoll: "AI",
      subjects: [
        { code: "AI3501", name: "Machine Learning Lab", facultyEmail: "magantivenkatesh@adityauniversity.in" },
        { code: "AI3502", name: "Deep Learning & Computer Vision Lab", facultyEmail: "bollumanikyalarao@adityauniversity.in" },
        { code: "AI3503", name: "Natural Language Processing Lab", facultyEmail: "nallaakhila@adityauniversity.in" },
      ],
    },
    {
      dept: aidsDept,
      program: "B.Tech AI&DS",
      branchRoll: "DS",
      subjects: [
        { code: "DS3501", name: "Data Science & Analytics Lab", facultyEmail: "alamandasophia@adityauniversity.in" },
        { code: "DS3502", name: "Statistical Modeling & BI Lab", facultyEmail: "kaladigovindaraju@adityauniversity.in" },
        { code: "DS3503", name: "Big Data & Generative AI Lab", facultyEmail: "suneetharacharla@adityauniversity.in" },
      ],
    },
    {
      dept: itDept,
      program: "B.Tech IT",
      branchRoll: "IT",
      subjects: [
        { code: "IT3501", name: "Web & Cloud Systems Project", facultyEmail: "annemneedilakshmanarao@adityauniversity.in" },
        { code: "IT3502", name: "Full Stack & Big Data Lab", facultyEmail: "ivaranjaneyulu@adityauniversity.in" },
        { code: "IT3503", name: "DevOps & Cloud Security Lab", facultyEmail: "pediredlasrilatha@adityauniversity.in" },
      ],
    },
    {
      dept: cseDept,
      program: "B.Tech CSE",
      branchRoll: "CS",
      subjects: [
        { code: "CS3501", name: "Database Management Systems Lab", facultyEmail: "rvsalalitha@adityauniversity.in" },
        { code: "CS3502", name: "Software Engineering Project", facultyEmail: "tpabhakararao@adityauniversity.in" },
        { code: "CS3503", name: "Operating Systems & Distributed Lab", facultyEmail: "vkvkamesh@adityauniversity.in" },
      ],
    },
  ];

  const classTemplates = [
    { yearOfStudy: 2, yearPrefix: "25", section: "A", count: 55, offset: 1, labelYear: "2nd Year" },
    { yearOfStudy: 3, yearPrefix: "24", section: "A", count: 60, offset: 1, labelYear: "3rd Year" },
    { yearOfStudy: 3, yearPrefix: "24", section: "B", count: 55, offset: 61, labelYear: "3rd Year" },
    { yearOfStudy: 4, yearPrefix: "23", section: "A", count: 55, offset: 1, labelYear: "4th Year" },
  ];

  const studentBulkOps = [];
  const psBulkOps = [];
  const reviewCfgBulkOps = [];
  let classCount = 0;
  let assignmentCount = 0;

  for (const spec of departmentSpecs) {
    const classDocs = [];
    for (const tpl of classTemplates) {
      const cls = await upsertByFilter(
        ClassSection,
        { departmentId: spec.dept._id, academicYearId: academicYear._id, program: spec.program, yearOfStudy: tpl.yearOfStudy, section: tpl.section },
        {
          departmentId: spec.dept._id,
          academicYearId: academicYear._id,
          semesterId: semester._id,
          program: spec.program,
          yearOfStudy: tpl.yearOfStudy,
          section: tpl.section,
          label: `${tpl.labelYear} – ${spec.dept.code} – Section ${tpl.section}`,
          maxStudents: 60,
          coordinatorId: coordinator._id,
          status: "active",
        }
      );
      classDocs.push({ cls, tpl });
      classCount += 1;

      for (let i = 0; i < tpl.count; i += 1) {
        const num = tpl.offset + i;
        const rollNumber = `${tpl.yearPrefix}B11${spec.branchRoll}${String(num).padStart(3, "0")}`;
        const explicit = rollNumber === "24B11AI016" ? "Nikhil Student (AIML)" : null;
        const studentPasswordHash = await bcrypt.hash(rollNumber, 8);
        const baseDoc = {
          rollNumber,
          name: studentName(num + spec.dept.code.charCodeAt(0), explicit),
          email: `${rollNumber.toLowerCase()}@adityauniversity.in`,
          departmentId: spec.dept._id,
          classSectionId: cls._id,
          academicYearId: academicYear._id,
          semesterId: semester._id,
          tokenVersion: 0,
        };
        studentBulkOps.push({
          updateOne: {
            filter: { rollNumber },
            update: reset
              ? {
                  $set: { passwordHash: studentPasswordHash, status: "active" },
                  $setOnInsert: baseDoc,
                }
              : {
                  $setOnInsert: {
                    ...baseDoc,
                    passwordHash: studentPasswordHash,
                    status: "active",
                  },
                },
            upsert: true,
          },
        });
      }
    }

    // Create 3 subjects per department and assign all 3 labs to each of the 4 classes.
    // Every faculty member therefore handles 4 classes (one per class template).
    for (const subSpec of spec.subjects) {
      const subject = await upsertByFilter(
        Subject,
        { code: subSpec.code },
        {
          code: subSpec.code,
          name: subSpec.name,
          departmentId: spec.dept._id,
          credits: 2,
          description: `Project-oriented laboratory course for ${subSpec.name}.`,
          status: "active",
        }
      );
      const faculty = facByEmail.get(subSpec.facultyEmail);

      for (const { cls } of classDocs) {
        const assignment = await upsertByFilter(
          SubjectAssignment,
          { subjectId: subject._id, classSectionId: cls._id, academicYearId: academicYear._id, semesterId: semester._id },
          {
            subjectId: subject._id,
            classSectionId: cls._id,
            departmentId: spec.dept._id,
            academicYearId: academicYear._id,
            semesterId: semester._id,
            facultyId: faculty._id,
            coordinatorId: coordinator._id,
            defaultMinTeamSize: 2,
            defaultMaxTeamSize: 4,
            allowStudentTeamCreation: true,
            allowStudentProblemSelection: true,
            status: "active",
          }
        );
        assignmentCount += 1;

        for (const bp of DEFAULT_REVIEW_BLUEPRINTS) {
          reviewCfgBulkOps.push({
            updateOne: {
              filter: { subjectAssignmentId: assignment._id, stage: bp.stage },
              update: { $setOnInsert: { subjectAssignmentId: assignment._id, ...bp } },
              upsert: true,
            },
          });
        }

        for (const ps of problemBlueprintsFor(subSpec.name, subSpec.code)) {
          psBulkOps.push({
            updateOne: {
              filter: { subjectAssignmentId: assignment._id, title: ps.title },
              update: {
                $setOnInsert: {
                  subjectAssignmentId: assignment._id,
                  facultyId: faculty._id,
                  subjectId: subject._id,
                  classSectionId: cls._id,
                  ...ps,
                  ...(ps.status === "published" ? { publishedAt: new Date() } : {}),
                  createdBy: String(faculty._id),
                },
              },
              upsert: true,
            },
          });
        }
      }
    }
  }

  if (studentBulkOps.length) await Student.bulkWrite(studentBulkOps);
  if (reviewCfgBulkOps.length) await ReviewConfig.bulkWrite(reviewCfgBulkOps);
  if (psBulkOps.length) await ProblemStatement.bulkWrite(psBulkOps);

  console.log(`Local project seed completed (${classCount} classes, ${assignmentCount} subject assignments, ${studentBulkOps.length} student slots upserted, ${psBulkOps.length} problem statements upserted).`);
  console.log("Local dev accounts:");
  console.log("  AIML 3rd Year Sec A (60 students): 24B11AI001..24B11AI060 (includes 24B11AI016)");
  console.log("  AI&DS 3rd Year Sec A (60 students): 24B11DS001..24B11DS060");
  console.log("  IT 3rd Year Sec A (60 students): 24B11IT001..24B11IT060");
  console.log("  CSE 3rd Year Sec A (60 students): 24B11CS001..24B11CS060");
  console.log("  Faculty (4 classes each): magantivenkatesh@adityauniversity.in, alamandasophia@adityauniversity.in, annemneedilakshmanarao@adityauniversity.in, tpabhakararao@adityauniversity.in");
  console.log("  Coordinator (AIML & AI&DS): kovvuribhargavi@adityauniversity.in");
  console.log("  Student password: same as roll number (e.g. 24B11AI016, 24B11DS001, 24B11IT001, 24B11CS001)");
  console.log("  Faculty / Coordinator local seed password:", localPassword);

  await mongoose.disconnect();
}

if (require.main === module) {
  seedProjects().catch(async (err) => {
    console.error("Project seed refused or failed:", err?.message || "unknown error");
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}

module.exports = { seedProjects };
