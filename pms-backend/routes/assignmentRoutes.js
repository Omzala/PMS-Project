const express = require('express');
const router = express.Router();
const {
  createAssignment,
  listByDepartment,
  listForCurrentEmployee,
  updateAssignment,
  deleteAssignment,
} = require('../controllers/assignmentController');
const { protect } = require('../middleware/auth');

router.route('/').post(protect, createAssignment);
router.route('/department/:departmentId').get(protect, listByDepartment);
router.route('/mine').get(protect, listForCurrentEmployee);
router
  .route('/:assignmentId')
  .put(protect, updateAssignment)
  .delete(protect, deleteAssignment);

module.exports = router;

