const express = require("express");
const { body } = require("express-validator");
const {
  getAdminSettings,
  updateAdminSettings,
  getManagerSettings,
  updateManagerSettings,
  getEmployeeSettings,
  updateEmployeeSettings,
  getSharedSettings,
  updateSharedSettings,
} = require("../controllers/settingsController");
const { protect, admin, manager } = require("../middleware/auth");

const router = express.Router();

const adminValidators = [
  body("company.name").optional().isLength({ min: 2, max: 120 }),
  body("company.timezone").optional().isString(),
  body("performanceCycles.selfReview.startDate").optional().isISO8601(),
  body("performanceCycles.managerReview.startDate").optional().isISO8601(),
  body("goalSettings.goalTypes").optional().isArray(),
  body("reviewTemplates.ratingScale.min").optional().isInt({ min: 1 }),
  body("reviewTemplates.ratingScale.max").optional().isInt({ min: 1 }),
];

const managerValidators = [
  body("teamVisibility")
    .optional()
    .isIn(["team_public", "manager_only"])
    .withMessage("Invalid team visibility option"),
  body("reviewManagement.autoReminders").optional().isBoolean(),
  body("reviewManagement.escalationDays").optional().isInt({ min: 1, max: 14 }),
  body("feedbackAnonymity")
    .optional()
    .isIn(["anonymous", "partial", "visible"]),
];

const employeeValidators = [
  body("profile.bio").optional().isLength({ max: 500 }),
  body("profile.skills").optional().isArray(),
  body("profile.careerAspirations").optional().isLength({ max: 500 }),
  body("notifications.reviewReminders").optional().isBoolean(),
];

const sharedValidators = [
  body("account.language").optional().isLength({ min: 2, max: 10 }),
  body("account.timezone").optional().isString(),
  body("account.emailPreferences").optional().isArray(),
  body("security.twoFactorEnabled").optional().isBoolean(),
];

router.use(protect);

router
  .route("/admin")
  .get(admin, getAdminSettings)
  .put(admin, adminValidators, updateAdminSettings);

router
  .route("/manager")
  .get(manager, getManagerSettings)
  .put(manager, managerValidators, updateManagerSettings);

router
  .route("/employee")
  .get(getEmployeeSettings)
  .put(employeeValidators, updateEmployeeSettings);

router
  .route("/shared")
  .get(getSharedSettings)
  .put(sharedValidators, updateSharedSettings);

module.exports = router;
