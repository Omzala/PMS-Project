// backend/routes/authRoutes.js
const express = require("express");
const router = express.Router();
const { signIn } = require("../controllers/authController");

// ✅ POST /api/auth/signin
router.post("/signin", signIn);

module.exports = router;
