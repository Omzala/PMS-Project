const express = require('express');
const router = express.Router();
const {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  getUsersByDepartment,
  getUserStats,
  getUserNameByEmail,
  getDepartmentEmployeeNames,
  getUserProfileDetails,
} = require('../controllers/userController');
const { protect, admin } = require('../middleware/auth');

router.route('/')
  .get(protect, getUsers)
  .post(protect, admin, createUser);

router.route('/stats')
  .get(protect, admin, getUserStats);

router.route('/department/:departmentId')
  .get(protect, getUsersByDepartment);

router.route('/department/:departmentId/names')
  .get(protect, getDepartmentEmployeeNames);

router.route('/email/:email')
  .get(protect, getUserNameByEmail);

router.route('/profile-details/:id?')
  .get(protect, getUserProfileDetails);

router.route('/:id')
  .get(protect, getUserById)
  .put(protect, admin, updateUser)
  .delete(protect, admin, deleteUser);

module.exports = router;
