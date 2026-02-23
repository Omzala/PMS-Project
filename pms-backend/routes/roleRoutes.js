// backend/routes/roleRoutes.js
const express = require('express');
const router = express.Router();
const { getRoles, getRoleById } = require('../controllers/roleController');
const { protect } = require('../middleware/auth');

router.route('/')
  .get(protect, getRoles);

router.route('/:id')
  .get(protect, getRoleById);

module.exports = router;