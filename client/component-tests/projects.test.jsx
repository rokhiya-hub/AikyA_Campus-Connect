import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Projects from "../src/pages/Projects.jsx";
import { NAV_SECTIONS } from "../src/components/Sidebar.jsx";
import { parseRollNumberHint } from "../src/components/projects/projectHelpers.js";
import { api } from "../src/api/client.js";

let mockAuth = { user: null, loading: false, login: jest.fn(), logout: jest.fn() };
const mockToast = jest.fn();

jest.mock("../src/context/AuthContext.jsx", () => ({ useAuth: () => mockAuth }));
jest.mock("../src/context/ToastContext.jsx", () => ({ useToast: () => ({ toast: mockToast }) }));
jest.mock("../src/api/client.js", () => ({
  api: {
    projectStudentDashboard: jest.fn(),
    projectFacultyDashboard: jest.fn(),
    projectAdminCatalog: jest.fn(),
    projectAdminOverview: jest.fn(),
    projectWorkspace: jest.fn(),
    getReviewMatrix: jest.fn(),
    respondTeamInvitation: jest.fn(),
    exportSubjectMarksheet: jest.fn(),
    exportProjectOverview: jest.fn(),
  },
}));

const mount = (el) => render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{el}</MemoryRouter>);

beforeEach(() => {
  mockAuth = { user: null, loading: false, login: jest.fn(), logout: jest.fn() };
});

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

test("Sidebar includes Projects under Main directly below Departments", () => {
  const main = NAV_SECTIONS.find((s) => s.label === "Main");
  const idxDept = main.items.findIndex((i) => i.to === "/departments");
  const idxProj = main.items.findIndex((i) => i.to === "/projects");
  expect(idxDept).toBeGreaterThan(-1);
  expect(idxProj).toBe(idxDept + 1);
  expect(main.items[idxProj].label).toBe("Projects");
});

test("Projects page renders role sign-in when unauthenticated", () => {
  mount(<Projects />);
  expect(screen.getByText("AIKYA Projects Sign In")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Student" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Faculty" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Coordinator" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Admin" })).toBeTruthy();
});

test("Student dashboard shows subjects, invitations, problem statements, and released marks", async () => {
  mockAuth.user = { id: "s1", role: "student", name: "Aarav Sharma", rollNumber: "24A91A6101" };
  api.projectStudentDashboard.mockResolvedValue({
    student: { name: "Aarav Sharma", rollNumber: "24A91A6101", classSectionLabel: "3rd Year – AIML – Section A" },
    cards: { mySubjects: 1, myTeams: 1, activeProjects: 1, upcomingReviews: 1 },
    subjects: [{ _id: "a1", subject: { code: "AI3501", name: "Machine Learning Lab" }, faculty: { name: "Dr. Venkatesh" }, stats: { publishedProblemStatements: 1 } }],
    teams: [{ _id: "t1", teamCode: "PRJ-01", name: "Team Alpha", subjectAssignmentId: "a1", status: "approved", progressStage: "review_1", subject: { code: "AI3501", name: "Machine Learning Lab" }, members: [], evaluations: [{ stage: 1, status: "completed" }] }],
    invitations: [],
    upcomingReviews: [],
    marksSummary: [{
      teamId: "t1",
      teamCode: "PRJ-01",
      teamName: "Team Alpha",
      subjectName: "Machine Learning Lab",
      subjectCode: "AI3501",
      totalObtained: 18,
      releasedMax: 20,
      totalPossibleMax: 100,
      percentage: 90,
      stages: [
        { stage: 1, title: "Review 1", obtainedMarks: 18, maxMarks: 20, status: "Released", remarks: "Strong" },
        { stage: 2, title: "Review 2", obtainedMarks: null, maxMarks: 30, status: "Not Released", remarks: "" },
        { stage: 3, title: "Review 3", obtainedMarks: null, maxMarks: 50, status: "Not Released", remarks: "" },
      ],
    }],
  });
  api.projectWorkspace.mockResolvedValue({
    assignment: { _id: "a1", defaultMinTeamSize: 2, defaultMaxTeamSize: 4 },
    subject: { code: "AI3501", name: "Machine Learning Lab" },
    classSection: { label: "3rd Year – AIML – Section A" },
    faculty: { name: "Dr. Venkatesh" },
    problemStatements: [{ _id: "ps1", title: "Campus Load Forecasting", description: "Predict block load", objectives: "RMSE < 8%", technologies: ["Python"], facultyName: "Dr. Venkatesh", minTeamSize: 2, maxTeamSize: 4, selectedTeamCount: 1, submissionDeadline: "2026-12-20T00:00:00Z" }],
    classmates: [],
    myTeam: { _id: "t1", teamCode: "PRJ-01", name: "Team Alpha", leaderId: "s1", problemStatementId: "ps1", status: "approved", selectionStatus: "approved", progressStage: "review_1", problemStatement: { title: "Campus Load Forecasting" }, members: [{ _id: "m1", studentId: "s1", name: "Aarav Sharma", rollNumber: "24A91A6101", role: "leader" }], evaluations: [{ stage: 1, status: "completed" }], schedules: [], submissions: [], feedback: [], consultations: [], invitations: [] },
  });

  mount(<Projects />);
  await screen.findByText(/Aarav Sharma — Student Project Workspace/);
  expect((await screen.findAllByText(/Campus Load Forecasting/)).length).toBeGreaterThanOrEqual(1);

  fireEvent.click(screen.getByRole("button", { name: /Marks Dashboard/ }));
  expect(screen.getByText("18")).toBeTruthy();
  expect(screen.getAllByText("Not Released").length).toBe(2);
});

test("Admin/Coordinator dashboard renders monitoring metrics and Excel export", async () => {
  mockAuth.user = { id: "c1", role: "coordinator", name: "Dr. Coordinator", isCoordinator: true };
  api.projectAdminCatalog.mockResolvedValue({
    departments: [{ _id: "d1", code: "AIML", name: "AI & ML" }],
    academicYears: [{ _id: "y1", name: "2026-27", code: "AY-26-27" }],
    semesters: [{ _id: "s1", name: "Sem 5", number: 5 }],
    classSections: [{ _id: "c1", label: "3rd Year – AIML – Section A" }],
    subjects: [{ _id: "sub1", code: "AI3501", name: "Machine Learning Lab" }],
    faculty: [{ _id: "f1", name: "Dr. Venkatesh" }],
    students: [],
    subjectAssignments: [],
  });
  api.projectAdminOverview.mockResolvedValue({
    cards: { totalDepartments: 1, totalSubjects: 1, totalAssignedFaculty: 1, totalParticipatingClasses: 1, totalStudentTeams: 4, activeProjects: 3, completedProjects: 1, pendingReviews: 5, reviewCompletionPct: 58 },
    departmentReports: [{ departmentId: "d1", departmentCode: "AIML", departmentName: "AI & ML", assignments: 1, teams: 4, completedProjects: 1, reviewCompletionPct: 58 }],
    facultyWorkload: [{ facultyId: "f1", facultyName: "Dr. Venkatesh", departmentName: "AIML", subjectCount: 1, classCount: 1, teamCount: 4, pendingReviews: 5, completedReviews: 7 }],
    classProgress: [{ classSectionId: "c1", label: "3rd Year – AIML – Section A", teamCount: 4, approvedTeams: 4, completedProjects: 1, reviewCompletionPct: 58, submissionRatePct: 75 }],
    assignments: [],
    recentTeams: [{ _id: "t1", teamCode: "PRJ-01", name: "Team Alpha", subjectName: "Machine Learning Lab", classLabel: "3rd Year – AIML – Section A", facultyName: "Dr. Venkatesh", status: "approved", progressStage: "review_2" }],
  });

  mount(<Projects />);
  await screen.findByText("Academic Project Monitoring & Administration");
  expect(screen.getByText("58% complete")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Export Excel Report/ })).toBeTruthy();
});

test("parseRollNumberHint maps 24B11AI, 24B11DS, and 24B11IT to matching departments", () => {
  expect(parseRollNumberHint("24b11ai016")).toEqual({
    rollNumber: "24B11AI016",
    batchYear: "24",
    branchCode: "AI",
    departmentCode: "AIML",
    suggestedEmail: "24b11ai016@adityauniversity.in",
  });
  expect(parseRollNumberHint("24B11DS005").departmentCode).toBe("AI&DS");
  expect(parseRollNumberHint("24B11IT012").departmentCode).toBe("IT");
});

test("Faculty dashboard renders workspace cards, review matrix, and Create Problem Statement modal", async () => {
  mockAuth.user = { id: "f1", role: "faculty", name: "Dr. Venkatesh", isCoordinator: false };
  api.projectFacultyDashboard.mockResolvedValue({
    cards: { assignedSubjects: 1, assignedClasses: 1, totalStudentTeams: 1, activeProjects: 1, pendingReviews: 2, completedReviews: 1, pendingEvaluations: 2 },
    assignments: [{ _id: "a1", subject: { code: "AI3501", name: "Machine Learning Lab" }, classSection: { label: "3rd Year – AIML – Section A" }, stats: { studentCount: 70, teamCount: 14, pendingReviews: 2 } }],
  });
  api.projectWorkspace.mockResolvedValue({
    assignment: { _id: "a1", defaultMinTeamSize: 2, defaultMaxTeamSize: 4 },
    subject: { code: "AI3501", name: "Machine Learning Lab" },
    classSection: { label: "3rd Year – AIML – Section A" },
    students: [],
    teams: [],
    problemStatements: [],
    schedules: [],
    evaluations: [],
    marks: [],
  });
  api.getReviewMatrix.mockResolvedValue({
    configs: [{ stage: 1, title: "Review 1", maxMarks: 20, criteria: [] }],
    matrix: [{ teamId: "t1", teamCode: "PRJ-01", teamName: "Team Alpha", review1: { status: "completed", publishedCount: 3, draftCount: 0 }, review2: { status: "pending", publishedCount: 0, draftCount: 0 }, review3: { status: "pending", publishedCount: 0, draftCount: 0 }, overallStatus: "In Progress" }],
  });

  mount(<Projects />);
  await screen.findByText("Your Assigned Subject Workspaces");
  await screen.findByRole("button", { name: /Create Problem Statement/ });

  fireEvent.click(screen.getByRole("button", { name: /Create Problem Statement/ }));
  expect(screen.getByRole("dialog", { name: "Problem statement form" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  fireEvent.click(screen.getByRole("button", { name: "Reviews & Marks" }));
  expect(screen.getByText("Team Alpha")).toBeTruthy();
});

test("Dev quick-fill autofills student roll number into both username and password", () => {
  globalThis.__AIKYA_DEV_SERVER__ = true;
  try {
    mount(<Projects />);
    fireEvent.click(screen.getByRole("button", { name: "AIML 24B11AI016" }));
    expect(screen.getByPlaceholderText("24B11AI016 or email").value).toBe("24B11AI016");
    expect(document.querySelector('input[name="password"]').value).toBe("24B11AI016");
  } finally {
    delete globalThis.__AIKYA_DEV_SERVER__;
  }
});
