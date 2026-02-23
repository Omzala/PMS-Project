const express = require('express');
const router = express.Router();
const {
  getKPIs,
  getKPIById,
  createKPI,
  updateKPI,
  deleteKPI,
  getKPIsByUser,
  updateKPIProgress
} = require('../controllers/kpiController');
const { protect, admin, adminOrHod } = require('../middleware/auth');

router.route('/')
  .get(protect, getKPIs)
  .post(protect, adminOrHod, createKPI);

router.route('/:id')
  .get(protect, getKPIById)
  .put(protect, adminOrHod, updateKPI)
  .delete(protect, admin, deleteKPI);

router.route('/:id/progress')
  .patch(protect, updateKPIProgress);

router.route('/user/:userId')
  .get(protect, getKPIsByUser);

module.exports = router;
