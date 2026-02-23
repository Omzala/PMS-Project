const express = require("express");
const router = express.Router();
const {
  getHodNotifications,
  getAdminNotifications,
  getEmployeeNotifications,
  markNotificationsRead,
  markNotificationsUnread,
} = require("../controllers/notificationController");
const { protect, manager, admin } = require("../middleware/auth");

router.get("/hod", protect, manager, getHodNotifications);
router.get("/admin", protect, admin, getAdminNotifications);
router.get("/employee", protect, getEmployeeNotifications);
router.post("/read", protect, markNotificationsRead);
router.post("/unread", protect, markNotificationsUnread);

module.exports = router;
