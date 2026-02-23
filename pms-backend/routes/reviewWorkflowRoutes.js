const express = require('express');
const {
  getStageTemplates,
  createEmployeeReview,
  listMyReviews,
  listReviewsByStage,
  listCompletedReviews,
  getReviewById,
  submitStageResponses,
  downloadReviewPdf,
  assignStageReviewer,
  initiateReviewCycle,
} = require('../controllers/reviewWorkflowController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/', protect, createEmployeeReview);
router.post('/initiate', protect, initiateReviewCycle);
router.get('/templates', protect, getStageTemplates);
router.get('/mine', protect, listMyReviews);
router.get('/stage/:stageKey', protect, listReviewsByStage);
router.get('/completed', protect, listCompletedReviews);
router.get('/:id/pdf', protect, downloadReviewPdf);
router.get('/:id', protect, getReviewById);
router.post('/:id/submit', protect, submitStageResponses);
router.patch('/:id/stage/:stageKey/assign', protect, assignStageReviewer);

module.exports = router;
