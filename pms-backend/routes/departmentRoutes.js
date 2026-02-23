const express = require('express');
const router = express.Router();
const {
  getDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment
} = require('../controllers/departmentController');
const { protect, admin } = require('../middleware/auth');

router.route('/')
  .get(protect, getDepartments)
  .post(protect, admin, createDepartment);

router.route('/:id')
  .get(protect, getDepartmentById)
  .put(protect, admin, updateDepartment)
  .delete(protect, admin, deleteDepartment);

module.exports = router;
