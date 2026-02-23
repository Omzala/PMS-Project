const express = require('express');
const router = express.Router();
const {
  getKRAs,
  getKRAById,
  createKRA,
  updateKRA,
  deleteKRA,
  getKRAsByDepartment
} = require('../controllers/kraController');
const { protect, admin, adminOrHod } = require('../middleware/auth');

router.route('/')
  .get(protect, getKRAs)
  .post(protect, adminOrHod, createKRA);

router.route('/:id')
  .get(protect, getKRAById)
  .put(protect, adminOrHod, updateKRA)
  .delete(protect, admin, deleteKRA);

router.route('/department/:departmentId')
  .get(protect, getKRAsByDepartment);

module.exports = router;
