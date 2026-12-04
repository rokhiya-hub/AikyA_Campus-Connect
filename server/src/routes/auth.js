const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { signToken, requireAuth } = require("../middleware/auth");
const DefaultFaculty = require("../models/Faculty");
const DefaultStudent = require("../models/Student");
const { asyncRoute, HttpError } = require("../middleware/errors");
const { parse, login, validateQuery } = require("../validation");

function canQueryModel(Model) {
  return Boolean(Model && (Model.records || mongoose.connection.readyState === 1));
}

function createAuthRouter(Faculty = DefaultFaculty, limiter, ShopOwner, verifyDriver, Student = DefaultStudent) {
  const router = express.Router();
  // Cache only the configured admin hash; bcrypt comparisons never block the event loop.
  const configuredPassword = process.env.ADMIN_PASSWORD;
  const adminHash = configuredPassword ? bcrypt.hash(configuredPassword, 12) : Promise.resolve(null);

  router.post("/login", limiter, validateQuery(), asyncRoute(async (req, res) => {
    const { username, password, accountType = "auto" } = parse(login, req.body);
    if (!process.env.JWT_SECRET?.trim()) throw new HttpError(503, "Authentication is not configured");

    if (accountType === "auto" || accountType === "admin") {
      const adminUser = process.env.ADMIN_USERNAME;
      if (adminUser && username === adminUser && configuredPassword && await bcrypt.compare(password, await adminHash)) {
        return res.json({
          token: signToken({ role: "admin", sub: adminUser, username: adminUser }),
          role: "admin",
          username: adminUser,
          name: "Campus Administrator",
        });
      }
      if (accountType === "admin") throw new HttpError(401, "Invalid admin username or password");
    }

    if (accountType === "auto" || accountType === "faculty" || accountType === "coordinator") {
      if (canQueryModel(Faculty)) {
        // Only a validated string reaches the selector. No object operators can enter it.
        const emailLower = username.toLowerCase();
        const faculty = await Faculty.findOne({ $or: [{ email: username }, { email: emailLower }] }).select("+passwordHash").maxTimeMS(3000);
        if (faculty?.passwordHash && await bcrypt.compare(password, faculty.passwordHash)) {
          if (accountType === "coordinator" && !faculty.isCoordinator) {
            throw new HttpError(403, "Coordinator access has not been enabled for this faculty account");
          }
          const role = accountType === "coordinator" ? "coordinator" : "faculty";
          const coordinatorDepartmentIds = (faculty.coordinatorDepartmentIds || []).map(String);
          return res.json({
            token: signToken({
              role,
              sub: String(faculty._id),
              username: faculty.email,
              isCoordinator: !!faculty.isCoordinator,
              coordinatorDepartmentIds,
            }),
            role,
            username: faculty.email,
            name: faculty.name,
            facultyId: String(faculty._id),
            departmentId: faculty.departmentId ? String(faculty.departmentId) : undefined,
            departmentName: faculty.departmentName,
            isCoordinator: !!faculty.isCoordinator,
            coordinatorDepartmentIds,
          });
        }
      }
      if (accountType === "faculty" || accountType === "coordinator") {
        throw new HttpError(401, "Invalid email or password");
      }
    }

    if (accountType === "auto" || accountType === "student") {
      if (canQueryModel(Student)) {
        const emailLower = username.toLowerCase();
        const rollUpper = username.toUpperCase();
        const student = await Student.findOne({ $or: [{ email: emailLower }, { rollNumber: rollUpper }] })
          .select("+passwordHash")
          .maxTimeMS(3000);
        const studentPasswordMatch =
          Boolean(student?.passwordHash && student.status === "active") &&
          ((await bcrypt.compare(password, student.passwordHash)) ||
            (password.toUpperCase() === student.rollNumber && (await bcrypt.compare(student.rollNumber, student.passwordHash))));
        if (studentPasswordMatch) {
          return res.json({
            token: signToken({
              role: "student",
              sub: String(student._id),
              username: student.email,
              tokenVersion: student.tokenVersion || 0,
            }),
            role: "student",
            username: student.email,
            name: student.name,
            studentId: String(student._id),
            rollNumber: student.rollNumber,
            departmentId: String(student.departmentId),
            classSectionId: String(student.classSectionId),
            academicYearId: student.academicYearId ? String(student.academicYearId) : undefined,
            semesterId: student.semesterId ? String(student.semesterId) : undefined,
          });
        }
      }
    }

    throw new HttpError(401, "Invalid email/username or password");
  }));

  router.get("/me", requireAuth, validateQuery(), asyncRoute(async (req, res) => {
    if (req.admin.role === "driver") {
      if (!verifyDriver) throw new HttpError(403, "Use the driver tracking interface");
      await verifyDriver(req.admin);
    }
    if (req.admin.role === "shop_owner") await require("./shops").ownerSession(ShopOwner, req.admin);
    const { role, username, sub } = req.admin;
    const extra = {};
    if (role === "student" && canQueryModel(Student)) {
      const student = await Student.findById(sub).maxTimeMS(2000);
      if (!student || student.status !== "active" || (student.tokenVersion || 0) !== (req.admin.tokenVersion || 0)) {
        throw new HttpError(401, "Student account is inactive; sign in again");
      }
      extra.name = student.name;
      extra.studentId = String(student._id);
      extra.rollNumber = student.rollNumber;
      extra.departmentId = String(student.departmentId);
      extra.classSectionId = String(student.classSectionId);
      extra.academicYearId = student.academicYearId ? String(student.academicYearId) : undefined;
      extra.semesterId = student.semesterId ? String(student.semesterId) : undefined;
    } else if ((role === "faculty" || role === "coordinator") && canQueryModel(Faculty)) {
      const faculty = await Faculty.findById(sub).maxTimeMS(2000);
      if (faculty) {
        if (role === "coordinator" && !faculty.isCoordinator) {
          throw new HttpError(403, "Coordinator access revoked");
        }
        extra.name = faculty.name;
        extra.facultyId = String(faculty._id);
        extra.departmentId = faculty.departmentId ? String(faculty.departmentId) : undefined;
        extra.departmentName = faculty.departmentName;
        extra.isCoordinator = !!faculty.isCoordinator;
        extra.coordinatorDepartmentIds = (faculty.coordinatorDepartmentIds || []).map(String);
      }
    }
    res.json({ role, username, sub, ...extra });
  }));

  return router;
}

module.exports = createAuthRouter;
