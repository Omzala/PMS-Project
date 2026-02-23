const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  logDueDateChange,
  getLatestDueDateChange,
} = require('../controllers/taskDueDateHistoryController');

router.post('/', protect, logDueDateChange);
router.get('/:taskId/latest', protect, getLatestDueDateChange);

module.exports = router;
