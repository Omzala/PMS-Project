const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { body, validationResult } = require("express-validator");
const User = require("../models/User");
const ProfileUpdateLog = require("../models/ProfileUpdateLog");
const { protect, manager } = require("../middleware/auth");

const router = express.Router();

const uploadsDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_, file, cb) => cb(null, `avatar-${Date.now()}${path.extname(file.originalname)}`),
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads allowed"));
    }
    cb(null, true);
  },
});

const DEFAULT_PERFORMANCE = Object.freeze({
  currentRating: 0,
  goalsCompleted: 0,
  totalGoals: 0,
  feedback: "",
  achievements: [],
});

const DEFAULT_ATTENDANCE = Object.freeze({
  summary: { present: 0, late: 0, absent: 0 },
  recentAttendance: [],
});

const DEFAULT_SETTINGS = Object.freeze({
  profile: {
    avatar: null,
    outOfOffice: {
      enabled: false,
      startDate: null,
      endDate: null,
      note: "",
    },
  },
  notifications: { email: true, sms: false, push: true },
  preferences: { theme: "system", language: "en", workMode: "onsite" },
});

const toPlain = (value) =>
  value && typeof value.toObject === "function" ? value.toObject() : value;

const mergeDeep = (target = {}, source = {}) => {
  const base = Array.isArray(target) ? [...target] : { ...target };
  if (!source || typeof source !== "object") {
    return base;
  }
  Object.keys(source).forEach((key) => {
    const sourceValue = source[key];
    const baseValue = base[key];
    if (
      sourceValue &&
      typeof sourceValue === "object" &&
      !Array.isArray(sourceValue)
    ) {
      base[key] = mergeDeep(baseValue || {}, sourceValue);
    } else {
      base[key] = sourceValue;
    }
  });
  return base;
};

const clamp = (value, min, max) => {
  if (value === undefined || value === null || Number.isNaN(Number(value))) {
    return min;
  }
  return Math.min(Math.max(Number(value), min), max);
};

const httpError = (status, message) => {
  const error = new Error(message);
  error.statusCode = status;
  return error;
};

const validate = (rules = []) => [
  ...rules,
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({
        message: "Validation failed",
        errors: errors.array(),
      });
    }
    next();
  },
];

const fetchProfileUser = async (
  req,
  identifier,
  { lean = true, enforceTeamScope = false } = {}
) => {
  const resolvedIdentifier = resolveUserIdentifier(identifier, req.user);
  const query = buildUserQuery(resolvedIdentifier);
  if (!query) {
    throw httpError(400, "User identifier is required");
  }

  const mongoQuery = populateProfile(User.findOne(query));
  const user = lean ? await mongoQuery.lean() : await mongoQuery;
  if (!user) {
    throw httpError(404, "Profile not found");
  }

  const canView = canViewProfile(user, req.user);
  if (!canView && !enforceTeamScope) {
    throw httpError(403, "Not authorized to view this profile");
  }
  if (enforceTeamScope && !canView) {
    throw httpError(403, "Not authorized to view this profile");
  }

  return user;
};

const ensureManagerOrAdmin = (target, actor) => {
  if (isAdminUser(actor)) return;
  if (isManagerUser(actor) && sameDepartment(target, actor)) return;
  throw httpError(403, "Not authorized to update this profile");
};

const respondWithError = (res, error, fallbackMessage) => {
  const status = error.statusCode || 500;
  const message = error.statusCode ? error.message : fallbackMessage;
  if (!error.statusCode) {
    console.error(fallbackMessage, error);
  }
  return res.status(status).json({ message });
};

const buildSelfHandler = (formatter) => async (req, res) => {
  try {
    const user = await fetchProfileUser(req, "me");
    res.json(formatter(user));
  } catch (error) {
    respondWithError(res, error, "Failed to load profile section");
  }
};

const buildTeamHandler = (formatter) => async (req, res) => {
  try {
    const user = await fetchProfileUser(req, req.params.userId, {
      enforceTeamScope: true,
    });
    res.json(formatter(user));
  } catch (error) {
    respondWithError(res, error, "Failed to load profile section");
  }
};

const ensureSelfOrAdmin = (target, actor) => {
  if (sameUser(target, actor)) return;
  if (isAdminUser(actor)) return;
  throw httpError(403, "Not authorized to update this profile");
};

const updateAvailabilityForUser = async ({
  req,
  targetIdentifier,
  payload,
  ensureAccess,
  enforceTeamScope = false,
}) => {
  if (
    payload.startDate &&
    payload.endDate &&
    new Date(payload.startDate) > new Date(payload.endDate)
  ) {
    throw httpError(422, "startDate must be before endDate");
  }

  const user = await fetchProfileUser(req, targetIdentifier, {
    lean: false,
    enforceTeamScope,
  });
  ensureAccess(user, req.user);

  const previousSnapshot = user.toObject({ depopulate: true });

  user.availability = {
    status: payload.status,
    startDate: payload.startDate || null,
    endDate: payload.endDate || null,
    reason: payload.reason || "",
    backupContact: payload.backupContact || null,
  };

  user.settings = user.settings || {};
  user.settings.profile = user.settings.profile || {};
  user.settings.profile.outOfOffice = {
    enabled: payload.status === "out_of_office",
    startDate: payload.startDate || null,
    endDate: payload.endDate || null,
    note: payload.reason || "",
  };

  user.markModified("availability");
  user.markModified("settings");

  await user.save();

  const freshUser = await populateProfile(User.findById(user._id)).lean();
  await logProfileChanges(previousSnapshot, freshUser, req.user);
  return freshUser;
};

const toIdString = (value) => {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && value._id) {
    return value._id.toString();
  }
  return value.toString();
};

const getRoleName = (user) => {
  if (!user || !user.roleId) return null;
  if (typeof user.roleId === "string") return user.roleId;
  return user.roleId.name || null;
};

const getPermissions = (user) => {
  if (!user || !user.roleId) return [];
  if (Array.isArray(user.roleId.permissions)) {
    return user.roleId.permissions;
  }
  return [];
};

const hasPermission = (user, permission) =>
  getPermissions(user).includes(permission);

const isAdminUser = (user) =>
  getRoleName(user) === "HOD" || hasPermission(user, "admin");

const isManagerUser = (user) =>
  ["HOD", "Associate HOD", "Team Leader"].includes(getRoleName(user)) ||
  hasPermission(user, "approve");

const sameUser = (target, actor) => {
  const targetId = toIdString(target?._id);
  const actorId = toIdString(actor?._id);
  return targetId && actorId && targetId === actorId;
};

const getDepartmentIdValue = (entity) => {
  const dept = entity?.departmentId;
  if (!dept) return null;
  if (typeof dept === "object" && dept._id) {
    return dept._id.toString();
  }
  return dept.toString();
};

const sameDepartment = (target, actor) => {
  const targetDept = getDepartmentIdValue(target);
  const actorDept = getDepartmentIdValue(actor);
  return targetDept && actorDept && targetDept === actorDept;
};

const canViewProfile = (target, actor) => {
  if (!actor || !target) return false;
  if (isAdminUser(actor)) return true;
  if (sameUser(target, actor)) return true;
  if (isManagerUser(actor) && sameDepartment(target, actor)) return true;
  return false;
};

const canEditProfile = (target, actor) => {
  if (!actor || !target) return false;
  if (sameUser(target, actor)) return true;
  if (isAdminUser(actor)) return true;
  return false;
};

const resolveUserIdentifier = (rawId, authUser) => {
  if (!rawId || rawId === "me") {
    return authUser?.employeeCode || authUser?._id?.toString() || null;
  }
  return rawId;
};

const buildUserQuery = (identifier) => {
  if (!identifier) return null;
  if (mongoose.Types.ObjectId.isValid(identifier)) {
    return { _id: identifier };
  }
  return {
    $or: [
      { employeeCode: identifier },
      { "personalInfo.employeeCode": identifier },
    ],
  };
};

const populateProfile = (query) =>
  query
    .populate("departmentId", "name code")
    .populate("managerId", "firstName lastName email designation")
    .populate("roleId", "name permissions");

const formatProfileResponse = (user) => {
  const personalInfo = toPlain(user.personalInfo) || {};
  const contactInfo = toPlain(user.contactInfo) || {};
  const performance = mergeDeep(
    DEFAULT_PERFORMANCE,
    toPlain(user.performance) || {}
  );
  const attendance = toPlain(user.attendance) || {};
  const attendanceSummary = mergeDeep(
    DEFAULT_ATTENDANCE.summary,
    attendance.summary || {}
  );
  const recentAttendance = (attendance.recentAttendance || []).map((record) => ({
    date: record.date ? new Date(record.date).toISOString() : null,
    status: record.status,
    checkIn: record.checkIn,
    checkOut: record.checkOut,
  }));
  const settings = mergeDeep(DEFAULT_SETTINGS, toPlain(user.settings) || {});
  const managerName =
    personalInfo.reportingManager ||
    (user.managerId
      ? `${user.managerId.firstName} ${user.managerId.lastName}`
      : null);

  return {
    id: user._id,
    personalInfo: {
      name:
        personalInfo.fullName ||
        `${user.firstName || ""} ${user.lastName || ""}`.trim(),
      employeeId: personalInfo.employeeCode || user.employeeCode,
      role:
        personalInfo.roleTitle ||
        user.designation ||
        user.roleId?.name ||
        null,
      department: personalInfo.department || user.departmentId?.name || null,
      reportingManager: managerName,
      joiningDate: personalInfo.joiningDate || user.joinedAt,
      workLocation: personalInfo.workLocation || user.workLocation || null,
      gender: personalInfo.gender || user.gender || null,
      bio: personalInfo.bio || "",
    },
    contactInfo: {
      email: contactInfo.email || user.email,
      phone: contactInfo.phone || user.phone,
      alternatePhone:
        contactInfo.alternatePhone ||
        contactInfo.alternatePhoneNumber ||
        user.alternatePhone ||
        user.alternatePhoneNumber ||
        "",
      address: contactInfo.address || user.address || "",
      emergencyContact: contactInfo.emergencyContact || null,
    },
    performance,
    attendance: {
      summary: attendanceSummary,
      recentAttendance,
    },
    settings,
  };
};

const buildAvatarUrl = (user) =>
  user.settings?.profile?.avatar || null;

const buildGoalsSummary = (performance = {}) => {
  const goals = Array.isArray(performance.goals) ? performance.goals : [];
  const totalGoals = performance.totalGoals || goals.length;
  const completedGoals =
    performance.goalsCompleted ||
    goals.filter((goal) => goal.status === "completed" || goal.progress === 100)
      .length;
  const inProgressGoals = goals.filter(
    (goal) => goal.status === "in_progress"
  ).length;
  const overdueGoals = goals.filter((goal) => {
    if (goal.status === "completed") return false;
    if (goal.status === "overdue") return true;
    if (!goal.targetDate) return false;
    return new Date(goal.targetDate) < new Date();
  }).length;

  const percentage =
    totalGoals > 0 ? Math.round((completedGoals / totalGoals) * 100) : 0;

  const recentGoals = goals
    .slice()
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
    .slice(0, 5)
    .map((goal) => ({
      id: goal._id?.toString(),
      title: goal.title,
      progress: clamp(goal.progress ?? 0, 0, 100),
      status: goal.status,
      targetDate: goal.targetDate,
    }));

  return {
    totalGoals,
    completedGoals,
    inProgressGoals,
    overdueGoals,
    percentage,
    recentGoals,
  };
};

const buildHeaderResponse = (user) => {
  const performance = toPlain(user.performance) || {};
  const goalsSummary = buildGoalsSummary(performance);

  return {
    name:
      user.personalInfo?.fullName ||
      `${user.firstName || ""} ${user.lastName || ""}`.trim(),
    position: user.personalInfo?.roleTitle || user.designation || "",
    employeeId: user.personalInfo?.employeeCode || user.employeeCode,
    avatar: buildAvatarUrl(user),
    overallRating: clamp(performance.currentRating ?? 0, 0, 5),
    goalsProgress: {
      completed: goalsSummary.completedGoals,
      total: goalsSummary.totalGoals,
      percentage: goalsSummary.percentage,
    },
  };
};

const buildPerformanceResponse = (user) => {
  const performance = toPlain(user.performance) || {};
  const goalsSummary = buildGoalsSummary(performance);

  return {
    overallRating: clamp(performance.currentRating ?? 0, 0, 5),
    ratingBreakdown: (performance.ratingBreakdown || []).map((item) => ({
      category: item.category,
      rating: clamp(item.rating ?? 0, 0, 5),
    })),
    goalsProgress: {
      completed: goalsSummary.completedGoals,
      total: goalsSummary.totalGoals,
      percentage: goalsSummary.percentage,
      goals: goalsSummary.recentGoals,
    },
  };
};

const buildBasicInfoResponse = (user) => {
  const personal = toPlain(user.personalInfo) || {};
  const managerName =
    personal.reportingManager ||
    (user.managerId
      ? `${user.managerId.firstName || ""} ${user.managerId.lastName || ""}`.trim()
      : null);

  return {
    fullName:
      personal.fullName ||
      `${user.firstName || ""} ${user.lastName || ""}`.trim(),
    employeeId: personal.employeeCode || user.employeeCode,
    role: personal.roleTitle || user.designation || "",
    department: personal.department || user.departmentId?.name || "",
    workLocation: personal.workLocation || "",
    gender: personal.gender || "",
    reportingManager: managerName,
    joiningDate: personal.joiningDate || user.joinedAt || null,
  };
};

const buildContactResponse = (user) => ({
  email: user.contactInfo?.email || user.email,
  phone: user.contactInfo?.phone || user.phone,
  alternatePhone:
    user.contactInfo?.alternatePhone ||
    user.contactInfo?.alternatePhoneNumber ||
    user.alternatePhone ||
    user.alternatePhoneNumber ||
    "",
  address: user.contactInfo?.address || "",
  reportingManager: user.managerId
    ? {
        id: user.managerId._id?.toString() || user.managerId,
        name: `${user.managerId.firstName || ""} ${
          user.managerId.lastName || ""
        }`.trim(),
        email: user.managerId.email || null,
      }
    : null,
});

const buildAvailabilityResponse = (user) => ({
  status: user.availability?.status || "available",
  startDate: user.availability?.startDate || null,
  endDate: user.availability?.endDate || null,
  reason: user.availability?.reason || "",
  backupContact: user.availability?.backupContact || null,
});

const buildAttendanceResponse = (user) => {
  const summary = user.attendance?.summary || {};
  return {
    presentDays: summary.presentDays ?? summary.present ?? 0,
    absentDays: summary.absentDays ?? summary.absent ?? 0,
    lateArrivals: summary.lateArrivals ?? summary.late ?? 0,
    leaveBalance: summary.leaveBalance ?? 0,
    currentStreak: summary.currentStreak ?? 0,
  };
};

const buildGoalsWidgetResponse = (user) => {
  const goalsSummary = buildGoalsSummary(user.performance || {});
  return {
    totalGoals: goalsSummary.totalGoals,
    completedGoals: goalsSummary.completedGoals,
    inProgressGoals: goalsSummary.inProgressGoals,
    overdueGoals: goalsSummary.overdueGoals,
    recentGoals: goalsSummary.recentGoals,
  };
};

const contactUpdateValidators = validate([
  body("email").optional().isEmail().withMessage("Invalid email format"),
  body("phone")
    .optional()
    .matches(/^[0-9+\-().\s]{6,20}$/)
    .withMessage("Invalid phone number"),
  body("alternatePhone")
    .optional()
    .matches(/^[0-9+\-().\s]{6,20}$/)
    .withMessage("Invalid alternate phone number"),
  body("address")
    .optional()
    .isLength({ max: 250 })
    .withMessage("Address is too long"),
  body("reportingManagerId")
    .optional()
    .isMongoId()
    .withMessage("Invalid manager id"),
]);

const availabilityValidators = validate([
  body("status")
    .isIn(["available", "out_of_office", "busy", "on_leave"])
    .withMessage("Invalid availability status"),
  body("startDate").optional().isISO8601().toDate(),
  body("endDate").optional().isISO8601().toDate(),
  body("reason").optional().isLength({ max: 200 }),
  body("backupContact").optional().isMongoId(),
]);

const basicInfoValidators = validate([
  body("fullName").optional().isLength({ min: 2, max: 120 }),
  body("employeeId").optional().isLength({ min: 2, max: 50 }),
  body("role").optional().isLength({ min: 2, max: 80 }),
  body("departmentId").optional().isMongoId(),
  body("departmentName").optional().isLength({ min: 2, max: 120 }),
]);

const normalisePersonalPayload = (payload = {}) => {
  const copy = { ...payload };
  if (copy.name && !copy.fullName) {
    copy.fullName = copy.name;
  }
  if (copy.employeeId && !copy.employeeCode) {
    copy.employeeCode = copy.employeeId;
  }
  if (copy.role && !copy.roleTitle) {
    copy.roleTitle = copy.role;
  }
  return copy;
};

const avatarUploadMiddleware = (req, res, next) => {
  upload.single("avatar")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message });
    }
    next();
  });
};

const flattenObject = (obj, prefix = "", target = {}) => {
  if (!obj || typeof obj !== "object") {
    if (prefix) target[prefix] = obj;
    return target;
  }
  Object.entries(obj).forEach(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flattenObject(value, path, target);
    } else {
      target[path] = Array.isArray(value) ? [...value] : value;
    }
  });
  return target;
};

const pickTrackedSections = (user = {}) => ({
  personalInfo: toPlain(user.personalInfo) || {},
  contactInfo: toPlain(user.contactInfo) || {},
  performance: toPlain(user.performance) || {},
  settings: {
    profile: toPlain(user.settings?.profile) || {},
  },
});

const valuesEqual = (a, b) => {
  if (a === b) return true;
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
};

const collectProfileChanges = (before, after) => {
  const beforeFlat = flattenObject(pickTrackedSections(before));
  const afterFlat = flattenObject(pickTrackedSections(after));
  const allKeys = new Set([...Object.keys(beforeFlat), ...Object.keys(afterFlat)]);
  const changes = [];

  allKeys.forEach((key) => {
    const prev = beforeFlat[key];
    const next = afterFlat[key];
    if (!valuesEqual(prev, next)) {
      changes.push({
        field: key,
        before: prev ?? null,
        after: next ?? null,
      });
    }
  });

  return changes;
};

const logProfileChanges = async (before, after, actor) => {
  const changes = collectProfileChanges(before, after);
  if (!changes.length) return;

  const departmentId =
    getDepartmentIdValue(before) ||
    getDepartmentIdValue(after) ||
    null;
  const departmentName =
    (after?.departmentId && after.departmentId.name) ||
    (before?.departmentId && before.departmentId.name) ||
    null;

  await ProfileUpdateLog.create({
    userId: after?._id || before?._id,
    employeeCode: after?.employeeCode || before?.employeeCode,
    employeeName:
      after?.personalInfo?.fullName ||
      before?.personalInfo?.fullName ||
      `${after?.firstName || before?.firstName || ""} ${
        after?.lastName || before?.lastName || ""
      }`.trim(),
    departmentId,
    departmentName,
    updatedBy: actor?._id,
    updatedByName:
      `${actor?.firstName || ""} ${actor?.lastName || ""}`.trim() ||
      actor?.email ||
      "Unknown",
    updatedByRole: getRoleName(actor),
    changes,
  });
};

const buildUpdatesQuery = (req) => {
  const query = {};
  const { departmentId, userId, employeeCode } = req.query;
  if (employeeCode) {
    query.employeeCode = employeeCode;
  }
  if (userId && mongoose.Types.ObjectId.isValid(userId)) {
    query.userId = userId;
  }
  if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
    query.departmentId = departmentId;
  }

  if (!isAdminUser(req.user)) {
    const scopeDept = getDepartmentIdValue(req.user);
    if (!scopeDept) {
      const err = new Error("Department not assigned");
      err.code = "NO_DEPARTMENT";
      throw err;
    }
    query.departmentId = scopeDept;
  }

  return query;
};

router.use(protect);

// Employee profile sections
router.get(
  "/employees/profile/header",
  buildSelfHandler(buildHeaderResponse)
);
router.get(
  "/employees/profile/performance",
  buildSelfHandler(buildPerformanceResponse)
);
router.get("/employees/profile/basic", buildSelfHandler(buildBasicInfoResponse));
router.get(
  "/employees/profile/contact",
  buildSelfHandler(buildContactResponse)
);
router.patch(
  "/employees/profile/contact",
  contactUpdateValidators,
  async (req, res) => {
    try {
      const user = await fetchProfileUser(req, "me", { lean: false });
      ensureSelfOrAdmin(user, req.user);
      const previousSnapshot = user.toObject({ depopulate: true });
      const payload = req.body || {};
      const currentContact = toPlain(user.contactInfo) || {};

      const nextContact = {
        ...currentContact,
        email: payload.email ?? currentContact.email ?? user.email,
        phone: payload.phone ?? currentContact.phone ?? user.phone,
        alternatePhone:
          payload.alternatePhone ??
          currentContact.alternatePhone ??
          "",
        address: payload.address ?? currentContact.address ?? "",
      };

      user.contactInfo = nextContact;

      if (payload.email) {
        user.email = payload.email.toLowerCase();
      }
      if (payload.phone) {
        user.phone = payload.phone;
      }
      if (payload.reportingManagerId) {
        user.managerId = payload.reportingManagerId;
        const personalInfo = toPlain(user.personalInfo) || {};
        if (Object.keys(personalInfo).length) {
          delete personalInfo.reportingManager;
          user.personalInfo = personalInfo;
        }
      }

      await user.save();

      const freshUser = await populateProfile(
        User.findById(user._id)
      ).lean();
      await logProfileChanges(previousSnapshot, freshUser, req.user);

      res.json(buildContactResponse(freshUser));
    } catch (error) {
      respondWithError(res, error, "Failed to update contact information");
    }
  }
);
router.get(
  "/employees/profile/availability",
  buildSelfHandler(buildAvailabilityResponse)
);
router.post(
  "/employees/profile/availability",
  availabilityValidators,
  async (req, res) => {
    try {
      const freshUser = await updateAvailabilityForUser({
        req,
        targetIdentifier: "me",
        payload: req.body || {},
        ensureAccess: ensureSelfOrAdmin,
      });

      res.json(buildAvailabilityResponse(freshUser));
    } catch (error) {
      respondWithError(res, error, "Failed to update availability");
    }
  }
);
router.post(
  "/management/team/:userId/profile/availability",
  manager,
  availabilityValidators,
  async (req, res) => {
    try {
      const freshUser = await updateAvailabilityForUser({
        req,
        targetIdentifier: req.params.userId,
        payload: req.body || {},
        ensureAccess: ensureManagerOrAdmin,
        enforceTeamScope: true,
      });

      res.json(buildAvailabilityResponse(freshUser));
    } catch (error) {
      respondWithError(res, error, "Failed to update availability");
    }
  }
);
router.get(
  "/employees/profile/attendance",
  buildSelfHandler(buildAttendanceResponse)
);
router.get(
  "/employees/profile/widgets/goals",
  buildSelfHandler(buildGoalsWidgetResponse)
);

// Manager view of team profiles
router.get(
  "/management/team/:userId/profile/header",
  manager,
  buildTeamHandler(buildHeaderResponse)
);
router.get(
  "/management/team/:userId/profile/performance",
  manager,
  buildTeamHandler(buildPerformanceResponse)
);
router.get(
  "/management/team/:userId/profile/basic",
  manager,
  buildTeamHandler(buildBasicInfoResponse)
);
router.get(
  "/management/team/:userId/profile/contact",
  manager,
  buildTeamHandler(buildContactResponse)
);
router.get(
  "/management/team/:userId/profile/availability",
  manager,
  buildTeamHandler(buildAvailabilityResponse)
);
router.patch(
  "/employees/profile/basic/:userId",
  manager,
  basicInfoValidators,
  async (req, res) => {
    try {
      const user = await fetchProfileUser(req, req.params.userId, {
        lean: false,
      });
      ensureManagerOrAdmin(user, req.user);
      const previousSnapshot = user.toObject({ depopulate: true });
      const payload = req.body || {};

      const personalInfo = { ...(toPlain(user.personalInfo) || {}) };

      if (payload.fullName) {
        const parts = payload.fullName.trim().split(/\s+/);
        user.firstName = parts[0];
        user.lastName = parts.slice(1).join(" ") || parts[0];
        personalInfo.fullName = payload.fullName;
      }

      if (payload.employeeId) {
        user.employeeCode = payload.employeeId;
        personalInfo.employeeCode = payload.employeeId;
      }

      if (payload.role) {
        user.designation = payload.role;
        personalInfo.roleTitle = payload.role;
      }

      if (payload.departmentId) {
        user.departmentId = payload.departmentId;
        delete personalInfo.department;
      }

      if (payload.departmentName) {
        personalInfo.department = payload.departmentName;
      }

      if (Object.keys(personalInfo).length) {
        user.personalInfo = personalInfo;
      }

      await user.save();

      const freshUser = await populateProfile(
        User.findById(user._id)
      ).lean();
      await logProfileChanges(previousSnapshot, freshUser, req.user);

      res.json(buildBasicInfoResponse(freshUser));
    } catch (error) {
      respondWithError(res, error, "Failed to update basic information");
    }
  }
);

router.get("/profile/:userId", async (req, res) => {
  try {
    const identifier = resolveUserIdentifier(req.params.userId, req.user);
    const query = buildUserQuery(identifier);
    if (!query) {
      return res.status(400).json({ message: "User identifier is required" });
    }

    const user = await populateProfile(User.findOne(query)).lean();
    if (!user) {
      return res.status(404).json({ message: "Profile not found" });
    }

    if (!canViewProfile(user, req.user)) {
      return res.status(403).json({ message: "Not authorized to view profile" });
    }

    res.json(formatProfileResponse(user));
  } catch (error) {
    console.error("Get profile error:", error);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
});

router.put("/profile/:userId", async (req, res) => {
  try {
    const identifier = resolveUserIdentifier(req.params.userId, req.user);
    const query = buildUserQuery(identifier);
    if (!query) {
      return res.status(400).json({ message: "User identifier is required" });
    }

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({ message: "Profile not found" });
    }

    if (!canEditProfile(user, req.user)) {
      return res.status(403).json({ message: "Not authorized to update profile" });
    }

    const previousSnapshot = user.toObject({ depopulate: true });

    const {
      personalInfo = {},
      contactInfo = {},
      performance = {},
      attendance = {},
    } = req.body || {};

    if (Object.keys(personalInfo).length) {
      const payload = normalisePersonalPayload(personalInfo);
      const mergedPersonal = {
        ...(toPlain(user.personalInfo) || {}),
        ...payload,
      };

      if (payload.employeeCode) {
        user.employeeCode = payload.employeeCode;
      }

      if (payload.fullName) {
        const [firstName, ...rest] = payload.fullName.trim().split(/\s+/);
        if (firstName) {
          user.firstName = firstName;
          user.lastName = rest.join(" ") || firstName;
        }
      }

      if (payload.roleTitle) {
        user.designation = payload.roleTitle;
      }

      if (payload.joiningDate) {
        user.joinedAt = payload.joiningDate;
      }

      user.personalInfo = mergedPersonal;
    }

    if (Object.keys(contactInfo).length) {
      const mergedContact = {
        ...(toPlain(user.contactInfo) || {}),
        ...contactInfo,
      };
      if (contactInfo.email) {
        user.email = contactInfo.email.toLowerCase();
      }
      if (contactInfo.phone) {
        user.phone = contactInfo.phone;
      }
      user.contactInfo = mergedContact;
    }

    if (Object.keys(performance).length) {
      const mergedPerformance = {
        ...(toPlain(user.performance) || {}),
        ...performance,
      };
      ["currentRating", "goalsCompleted", "totalGoals"].forEach((field) => {
        if (
          mergedPerformance[field] !== undefined &&
          mergedPerformance[field] !== null
        ) {
          mergedPerformance[field] = Number(mergedPerformance[field]);
        }
      });
      user.performance = mergedPerformance;
    }

    if (attendance.recentAttendance || attendance.summary) {
      const mergedAttendance = toPlain(user.attendance) || {};
      if (attendance.recentAttendance) {
        mergedAttendance.recentAttendance = attendance.recentAttendance;
      }
      if (attendance.summary) {
        mergedAttendance.summary = attendance.summary;
      }
      user.attendance = mergedAttendance;
    }

    await user.save();

    const freshUser = await populateProfile(User.findById(user._id)).lean();
    await logProfileChanges(previousSnapshot, freshUser, req.user);

    res.json(formatProfileResponse(freshUser));
  } catch (error) {
    console.error("Update profile error:", error);
    res.status(500).json({ message: "Failed to update profile" });
  }
});

router.get("/settings/:userId", async (req, res) => {
  try {
    const identifier = resolveUserIdentifier(req.params.userId, req.user);
    const query = buildUserQuery(identifier);
    if (!query) {
      return res.status(400).json({ message: "User identifier is required" });
    }

    const user = await User.findOne(query)
      .select("settings departmentId employeeCode firstName lastName")
      .populate("departmentId", "name")
      .lean();

    if (!user) {
      return res.status(404).json({ message: "Settings not found" });
    }

    if (!canViewProfile(user, req.user)) {
      return res.status(403).json({ message: "Not authorized to view settings" });
    }

    res.json(mergeDeep(DEFAULT_SETTINGS, user.settings || {}));
  } catch (error) {
    console.error("Get settings error:", error);
    res.status(500).json({ message: "Failed to fetch settings" });
  }
});

router.put("/settings/:userId", async (req, res) => {
  try {
    const identifier = resolveUserIdentifier(req.params.userId, req.user);
    const query = buildUserQuery(identifier);
    if (!query) {
      return res.status(400).json({ message: "User identifier is required" });
    }

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({ message: "Settings not found" });
    }

    if (!canEditProfile(user, req.user)) {
      return res.status(403).json({ message: "Not authorized to update settings" });
    }

    const previousSnapshot = user.toObject({ depopulate: true });
    const payload = req.body || {};
    user.settings = user.settings || {};

    ["profile", "notifications", "preferences"].forEach((section) => {
      if (payload[section]) {
        const current = toPlain(user.settings[section]) || {};
        user.settings[section] = mergeDeep(current, payload[section]);
      }
    });

    user.markModified("settings");
    await user.save();

    const freshUser = await populateProfile(User.findById(user._id)).lean();
    await logProfileChanges(previousSnapshot, freshUser, req.user);

    res.json(mergeDeep(DEFAULT_SETTINGS, toPlain(freshUser.settings) || {}));
  } catch (error) {
    console.error("Update settings error:", error);
    res.status(500).json({ message: "Failed to update settings" });
  }
});

router.post(
  "/upload-avatar",
  avatarUploadMiddleware,
  async (req, res) => {
    try {
      const identifier = resolveUserIdentifier(
        req.body.userId || req.user?.employeeCode || req.user?._id?.toString(),
        req.user
      );
      const query = buildUserQuery(identifier);
      if (!query) {
        return res.status(400).json({ message: "User identifier is required" });
      }

      if (!req.file) {
        return res.status(400).json({ message: "avatar file is required" });
      }

      const user = await User.findOne(query);
      if (!user) {
        return res.status(404).json({ message: "Profile not found" });
      }

      if (!canEditProfile(user, req.user)) {
        return res.status(403).json({ message: "Not authorized to update avatar" });
      }

      const previousSnapshot = user.toObject({ depopulate: true });
      const avatarUrl = `/uploads/${req.file.filename}`;
      user.settings = user.settings || {};
      user.settings.profile = user.settings.profile || {};
      user.settings.profile.avatar = avatarUrl;
      user.markModified("settings");

      await user.save();

      const freshUser = await populateProfile(User.findById(user._id)).lean();
      await logProfileChanges(previousSnapshot, freshUser, req.user);

      res.status(201).json({ avatarUrl });
    } catch (error) {
      console.error("Upload avatar error:", error);
      res.status(500).json({ message: "Failed to upload avatar" });
    }
  }
);

router.get("/profile/updates", manager, async (req, res) => {
  try {
    const query = buildUpdatesQuery(req);
    const limit = Math.min(Number(req.query.limit) || 50, 200);

    const updates = await ProfileUpdateLog.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.json({
      count: updates.length,
      updates: updates.map((log) => ({
        id: log._id,
        employee: {
          id: log.userId,
          employeeCode: log.employeeCode,
          name: log.employeeName,
          department: log.departmentName,
        },
        updatedBy: {
          id: log.updatedBy,
          name: log.updatedByName,
          role: log.updatedByRole,
        },
        changes: log.changes,
        changedAt: log.createdAt,
      })),
    });
  } catch (error) {
    if (error.code === "NO_DEPARTMENT") {
      return res.status(403).json({ message: error.message });
    }
    console.error("Get profile updates error:", error);
    res.status(500).json({ message: "Failed to fetch profile updates" });
  }
});

module.exports = router;
