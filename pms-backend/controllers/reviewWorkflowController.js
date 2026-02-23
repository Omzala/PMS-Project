const path = require('path');
const mongoose = require('mongoose');
const ReviewWorkflow = require('../models/ReviewWorkflow');
const User = require('../models/User');
const Department = require('../models/Department');
const generateReviewPdf = require('../utils/reviewPdfGenerator');
const {
  REVIEW_STAGE_ORDER,
  REVIEW_STAGE_TEMPLATES,
  getStageTemplate,
} = require('../config/reviewWorkflowConfig');

const objectIdEquals = (valueA, valueB) => {
  if (!valueA || !valueB) return false;
  const a = valueA.toString();
  const b = valueB.toString();
  return a === b;
};

const getObjectIdString = (value) => {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) return value.toString();
  if (typeof value === 'string') return value;
  if (value._id) return value._id.toString();
  return null;
};

const formatUserName = (user, fallback = 'System') => {
  if (!user) return fallback;
  if (typeof user === 'string') return user;
  const first = user.firstName || user?.profile?.firstName;
  const last = user.lastName || user?.profile?.lastName;
  const composed = [first, last].filter(Boolean).join(' ').trim();
  if (composed) return composed;
  if (user.fullName) return user.fullName;
  if (user.email) return user.email;
  return fallback;
};

const getRoleName = (user) =>
  user?.roleId?.name || user?.role || '';

const hasPermission = (user, permission) =>
  Array.isArray(user?.roleId?.permissions) &&
  user.roleId.permissions.includes(permission);

const isAdminUser = (user) =>
  getRoleName(user) === 'Admin' || hasPermission(user, 'admin');

const getUserDepartmentId = (user) => {
  if (!user?.departmentId) return null;
  return getObjectIdString(user.departmentId);
};

const getUserDepartmentName = (user) => {
  if (!user?.departmentId) return '';
  if (typeof user.departmentId === 'string') return '';
  return (user.departmentId.name || '').toLowerCase();
};

const matchesNamedStageDepartment = (stageKey, user) => {
  const template = getStageTemplate(stageKey);
  if (!template || template.departmentStrategy !== 'named' || !template.departmentName) {
    return false;
  }
  const userDeptName = getUserDepartmentName(user);
  return userDeptName && userDeptName.includes(template.departmentName.toLowerCase());
};

const getStageDepartmentId = (review, stage) => {
  if (stage?.assignedDepartment) {
    return getObjectIdString(stage.assignedDepartment);
  }
  if (stage?.key === 'department_hod') {
    return getObjectIdString(review.department);
  }
  return null;
};

const canAccessReview = (review, user) => {
  if (isAdminUser(user)) return true;
  if (objectIdEquals(review.employee, user._id)) return true;

  const userDeptId = getUserDepartmentId(user);
  if (!userDeptId) return false;

  if (review.department && getObjectIdString(review.department) === userDeptId) {
    return true;
  }

  return review.stages.some((stage) => {
    if (
      stage.assignedDepartment &&
      getObjectIdString(stage.assignedDepartment) === userDeptId
    ) {
      return true;
    }
    if (matchesNamedStageDepartment(stage.key, user)) {
      return true;
    }
    return false;
  });
};

const resolveDepartmentByName = async (name) => {
  if (!name) return null;
  return Department.findOne({
    name: { $regex: `^${name}$`, $options: 'i' },
  })
    .populate('hodId', 'firstName lastName email')
    .lean(false);
};

const buildStageInstances = async (employeeDepartment) => {
  const cache = {};

  const stageDocs = [];
  for (const template of REVIEW_STAGE_TEMPLATES) {
    let departmentDoc = null;
    if (template.departmentStrategy === 'employee') {
      departmentDoc = employeeDepartment;
    } else if (template.departmentStrategy === 'named' && template.departmentName) {
      const cacheKey = template.departmentName.toLowerCase();
      if (!cache[cacheKey]) {
        cache[cacheKey] = await resolveDepartmentByName(template.departmentName);
      }
      departmentDoc = cache[cacheKey];
    }

    const assignedUser = departmentDoc?.hodId;

    stageDocs.push({
      key: template.key,
      label: template.label,
      description: template.description,
      instructions: template.instructions,
      // PARALLEL FLOW: All stages start as 'in_progress' so they can be worked on simultaneously.
      status: 'in_progress',
      assignedDepartment: departmentDoc?._id || null,
      assignedDepartmentName: departmentDoc?.name || template.departmentName || null,
      assignedUser: assignedUser?._id || null,
      assignedUserName: assignedUser ? formatUserName(assignedUser) : null,
      questions: template.questions,
      answers: [],
    });
  }
  return stageDocs;
};

const findStageIndex = (review, stageKey) =>
  review.stages.findIndex((stage) => stage.key === stageKey);

const getNextStageKey = (stageKey) => {
  const index = REVIEW_STAGE_ORDER.indexOf(stageKey);
  if (index === -1) return null;
  return REVIEW_STAGE_ORDER[index + 1] || null;
};

const validateStageAnswers = (stage, answers = []) => {
  const questionMap = stage.questions.reduce((map, question) => {
    map[question.questionId] = question;
    return map;
  }, {});

  const normalizedAnswers = [];
  answers.forEach((answer) => {
    const question = questionMap[answer.questionId];
    if (!question) return;
    const normalized = { questionId: answer.questionId };

    switch (question.type) {
      case 'rating': {
        const value = Number(answer.value);
        if (Number.isNaN(value)) {
          throw new Error(`Rating for ${question.label} must be a number`);
        }
        const { min = 1, max = 5 } = question.ratingScale || {};
        if (value < min || value > max) {
          throw new Error(`Rating for ${question.label} must be between ${min} and ${max}`);
        }
        normalized.value = value;
        break;
      }
      case 'select': {
        const value = answer.value?.toString();
        if (question.options && !question.options.includes(value)) {
          throw new Error(`Invalid option selected for ${question.label}`);
        }
        normalized.value = value;
        break;
      }
      case 'number': {
        const value = Number(answer.value);
        if (Number.isNaN(value)) {
          throw new Error(`Value for ${question.label} must be a number`);
        }
        const { min = 0, max = 5 } = question.ratingScale || {};
        if (value < min || value > max) {
          throw new Error(`Value for ${question.label} must be between ${min} and ${max}`);
        }
        normalized.value = value;
        break;
      }
      default:
        normalized.value = answer.value;
    }

    if (answer.comment) {
      normalized.comment = answer.comment;
    }

    normalizedAnswers.push(normalized);
  });

  stage.questions.forEach((question) => {
    if (!question.required) return;
    const hasAnswer = normalizedAnswers.some(
      (answer) =>
        answer.questionId === question.questionId &&
        answer.value !== undefined &&
        answer.value !== null &&
        answer.value !== ''
    );
    if (!hasAnswer) {
      throw new Error(`Question "${question.label}" is required.`);
    }
  });

  return normalizedAnswers;
};

const addTimelineEvent = (review, stageKey, action, actor, message) => {
  review.timeline.push({
    stageKey,
    action,
    actor: actor?._id || actor || null,
    actorName: formatUserName(actor),
    at: new Date(),
    message,
  });
};

const canSubmitStage = (review, stageKey, user) => {
  // Admin only has read access, cannot submit unless they are the assigned user/HOD
  if (stageKey === 'employee') {
    return objectIdEquals(review.employee, user._id);
  }

  const stage = review.stages.find((item) => item.key === stageKey);
  if (!stage) return false;

  const userDeptId = getUserDepartmentId(user);
  if (!userDeptId) return false;

  const assignedDeptId = getStageDepartmentId(review, stage);
  if (assignedDeptId && assignedDeptId === userDeptId) {
    return true;
  }

  return matchesNamedStageDepartment(stageKey, user);
};

const moveWorkflowForward = async (review, actor) => {
  const currentStage = review.currentStageKey;
  const nextStageKey = getNextStageKey(currentStage);

  if (!nextStageKey) {
    review.status = 'completed';
    review.currentStageKey = null;
    review.completedAt = new Date();
    addTimelineEvent(review, currentStage, 'completed', actor, 'Workflow completed.');

    const pdfMeta = await generateReviewPdf(review);
    review.pdf = {
      ...pdfMeta,
      generatedBy: actor?._id || actor || null,
    };
    addTimelineEvent(review, 'hr', 'pdf_generated', actor, 'HR finalized and PDF generated.');
    return;
  }

  const nextStageIndex = findStageIndex(review, nextStageKey);
  if (nextStageIndex === -1) return;

  review.currentStageKey = nextStageKey;
  review.stages[nextStageIndex].status = 'in_progress';
  addTimelineEvent(
    review,
    nextStageKey,
    'stage_unlocked',
    actor,
    `${review.stages[nextStageIndex].label} is ready for responses.`
  );
};

const normalizeReviewResponse = (review) => {
  if (!review) return null;
  const plain = review.toObject ? review.toObject() : review;
  if (plain.pdf?.path) {
    plain.pdf.url = `/uploads/${plain.pdf.path}`.replace(/\\/g, '/');
  }
  return plain;
};

const getStageTemplates = (req, res) => {
  const cloned = REVIEW_STAGE_TEMPLATES.map((stage) => ({
    key: stage.key,
    label: stage.label,
    description: stage.description,
    instructions: stage.instructions,
    departmentStrategy: stage.departmentStrategy,
    departmentName: stage.departmentName || null,
    questions: stage.questions.map((question) => ({ ...question })),
  }));

  res.json({
    success: true,
    stages: cloned,
  });
};

const createEmployeeReview = async (req, res) => {
  try {
    console.log('[DEBUG] createEmployeeReview starting...');
    const { answers, submissionNote, title, periodLabel, employeeId } = req.body;
    const isAdmin = isAdminUser(req.user);

    const targetEmployeeId = employeeId && isAdmin
      ? employeeId
      : req.user._id;

    if (!isAdmin && !objectIdEquals(targetEmployeeId, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You can only submit your own review.',
      });
    }

    const employeeDoc = await User.findById(targetEmployeeId)
      .populate({
        path: 'departmentId',
        select: 'name hodId',
        populate: {
          path: 'hodId',
          select: 'firstName lastName email',
        },
      });

    if (!employeeDoc) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found.',
      });
    }

    if (!employeeDoc.departmentId) {
      return res.status(400).json({
        success: false,
        message: 'Employee is not assigned to a department.',
      });
    }

    const stages = await buildStageInstances(employeeDoc.departmentId);
    const review = new ReviewWorkflow({
      title: title || `${employeeDoc.firstName} ${employeeDoc.lastName} Review`,
      periodLabel: periodLabel || new Date().getFullYear().toString(),
      employee: employeeDoc._id,
      employeeSnapshot: {
        fullName: `${employeeDoc.firstName} ${employeeDoc.lastName}`,
        designation: employeeDoc.designation || '',
        departmentName: employeeDoc.departmentId.name,
      },
      department: employeeDoc.departmentId._id,
      currentStageKey: 'employee',
      stages,
      createdBy: req.user._id,
      status: 'in_progress',
      timeline: [],
    });

    const employeeStageIndex = findStageIndex(review, 'employee');
    const employeeStage = review.stages[employeeStageIndex];
    const normalizedAnswers = validateStageAnswers(employeeStage, answers);
    employeeStage.answers = normalizedAnswers;
    employeeStage.status = 'completed';
    employeeStage.submittedBy = req.user._id;
    employeeStage.submittedByName = formatUserName(req.user);
    employeeStage.submittedAt = new Date();
    employeeStage.submissionNote = submissionNote || null;

    addTimelineEvent(review, 'employee', 'submitted', req.user, 'Employee submitted their review.');

    await moveWorkflowForward(review, req.user);
    const saved = await review.save();
    return res.status(201).json({
      success: true,
      review: normalizeReviewResponse(saved),
    });
  } catch (error) {
    console.error('createEmployeeReview error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Could not create review.',
    });
  }
};

const listMyReviews = async (req, res) => {
  try {
    const reviews = await ReviewWorkflow.find({ employee: req.user._id }).sort({ updatedAt: -1 });
    res.json({
      success: true,
      reviews: reviews.map(normalizeReviewResponse),
    });
  } catch (error) {
    console.error('listMyReviews error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load your reviews.',
    });
  }
};

const buildStageFilterForUser = (stageKey, user) => {
  if (stageKey === 'employee') {
    return { employee: user._id };
  }

  if (isAdminUser(user)) {
    return {};
  }

  if (matchesNamedStageDepartment(stageKey, user)) {
    return {};
  }

  const userDeptId = getUserDepartmentId(user);
  if (!userDeptId) {
    return null;
  }

  return {
    'stages.assignedDepartment': new mongoose.Types.ObjectId(userDeptId),
  };
};

const listReviewsByStage = async (req, res) => {
  try {
    const { stageKey } = req.params;
    const { departmentId, employeeId } = req.query;
    const stageTemplate = getStageTemplate(stageKey);
    const requestedStageStatus = req.query.stageStatus;
    const effectiveStageStatus =
      requestedStageStatus ||
      (stageTemplate?.departmentStrategy === 'named' ? 'any' : 'in_progress');

    if (!stageTemplate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid stage key.',
      });
    }

    const filterByUser = buildStageFilterForUser(stageKey, req.user);
    if (filterByUser === null) {
      return res.json({ success: true, reviews: [] });
    }

    const stageMatch = { key: stageKey };
    if (effectiveStageStatus !== 'any') {
      stageMatch.status = effectiveStageStatus;
    }

    const query = {
      ...filterByUser,
      stages: { $elemMatch: stageMatch },
    };

    if (departmentId) {
      query.department = departmentId;
    }

    if (employeeId) {
      query.employee = employeeId;
    }

    const reviews = await ReviewWorkflow.find(query).sort({ updatedAt: -1 });
    res.json({
      success: true,
      reviews: reviews.map(normalizeReviewResponse),
    });
  } catch (error) {
    console.error('listReviewsByStage error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch stage reviews.',
    });
  }
};

const listCompletedReviews = async (req, res) => {
  try {
    const canViewCompleted =
      isAdminUser(req.user) ||
      matchesNamedStageDepartment('hr', req.user) ||
      matchesNamedStageDepartment('vigilance', req.user);

    if (!canViewCompleted) {
      return res.status(403).json({
        success: false,
        message: 'Only authorized reviewers can view completed reviews.',
      });
    }

    const { limit = 50, departmentId, employeeId } = req.query;
    const filters = { status: 'completed' };
    if (departmentId) {
      filters.department = departmentId;
    }
    if (employeeId) {
      filters.employee = employeeId;
    }

    const normalizedLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);

    const reviews = await ReviewWorkflow.find(filters)
      .sort({ completedAt: -1 })
      .limit(normalizedLimit);

    res.json({
      success: true,
      reviews: reviews.map(normalizeReviewResponse),
    });
  } catch (error) {
    console.error('listCompletedReviews error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch completed reviews.',
    });
  }
};

const getReviewById = async (req, res) => {
  try {
    const review = await ReviewWorkflow.findById(req.params.id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found.',
      });
    }

    // Ensure user department is populated for named checks (HR, Vigilance)
    const userId = req.user._id || req.user.id;
    if (!userId) {
      console.error('getReviewById: No user ID in request');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    console.log(`[DEBUG] getReviewById: Loading review ${req.params.id} for user ${userId}`);

    const user = await User.findById(userId).populate('departmentId');
    if (!user) return res.status(401).json({ success: false, message: 'User not found' });

    console.log(`[DEBUG] getReviewById: User loaded: ${user.email}, Dept: ${user.departmentId?.name}`);

    if (!canAccessReview(review, user)) {
      console.log(`[DEBUG] getReviewById: Access denied`);
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this review.',
      });
    }

    // BLIND REVIEW: Filter stages based on user role
    const sanitizeReviewForUser = (reviewDoc, user) => {
      // Admin and HR see everything
      if (isAdminUser(user) || matchesNamedStageDepartment('hr', user)) {
        return reviewDoc;
      }

      // PUBLIC RECORD: If review is completed, everyone involved can see the full record
      if (reviewDoc.status === 'completed') {
        return reviewDoc;
      }

      const reviewObj = reviewDoc.toObject ? reviewDoc.toObject() : reviewDoc;
      const userDeptId = getUserDepartmentId(user);
      const userId = user._id.toString();
      const isEmployee = objectIdEquals(reviewDoc.employee, user._id);

      // Determine allowed keys
      const allowedKeys = [];

      // Employee sees 'employee'
      if (isEmployee) allowedKeys.push('employee');

      // HOD sees 'department_hod' AND 'employee' (for context)
      // Check if user is HOD of review department OR explicitly assigned
      const isHod = (!isEmployee && reviewDoc.department && getObjectIdString(reviewDoc.department) === userDeptId) ||
        reviewDoc.stages.find(s => s.key === 'department_hod')?.assignedUser?.toString() === userId;

      if (isHod) {
        allowedKeys.push('department_hod');
        allowedKeys.push('employee'); // HOD needs to see self-rating
      }

      // Vigilance sees 'vigilance' AND 'employee' (for context)
      if (matchesNamedStageDepartment('vigilance', user)) {
        allowedKeys.push('vigilance');
        allowedKeys.push('employee');
      }

      // Filter
      reviewObj.stages = reviewObj.stages.filter(s => allowedKeys.includes(s.key));
      return reviewObj;
    };

    console.log(`[DEBUG] getReviewById: Sanitizing review`);
    const sanitized = sanitizeReviewForUser(review, user);
    console.log(`[DEBUG] getReviewById: Normalizing response`);
    const normalized = normalizeReviewResponse(sanitized);
    console.log(`[DEBUG] getReviewById: Sending response`);
    res.json({ success: true, review: normalized });
  } catch (error) {
    console.error('getReviewById error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load review.',
    });
  }
};

const submitStageResponses = async (req, res) => {
  try {
    const { id } = req.params;
    const { answers, submissionNote, stageKey } = req.body;

    const review = await ReviewWorkflow.findById(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found.',
      });
    }

    // Ensure user department is populated for named checks
    const userId = req.user._id || req.user.id;
    if (!userId) {
      console.error('submitStageResponses: No user ID');
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    const user = await User.findById(userId).populate('departmentId');
    if (!user) return res.status(401).json({ success: false, message: 'User not found' });

    // PARALLEL FLOW: No sequence check.
    // We strictly check permission via canSubmitStage.
    // The previous sequence check block is REMOVED.



    if (!canSubmitStage(review, stageKey, user)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to submit this stage.',
      });
    }

    const stageIndex = findStageIndex(review, stageKey);
    if (stageIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'Stage not found.',
      });
    }

    const stage = review.stages[stageIndex];
    if (stage.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'This stage has already been submitted.',
      });
    }

    const normalizedAnswers = validateStageAnswers(stage, answers);
    stage.answers = normalizedAnswers;
    stage.status = 'completed';
    stage.submittedBy = user._id;
    stage.submittedByName = formatUserName(user);
    stage.submittedAt = new Date();
    stage.submissionNote = submissionNote || null;

    addTimelineEvent(review, stageKey, 'submitted', user, `${stage.label} submitted responses.`);

    // CHECK FOR COMPLETION: If all stages are completed, calculate final rating
    const allCompleted = review.stages.every(s => s.status === 'completed');

    if (allCompleted) {
      review.status = 'completed';
      review.completedAt = new Date();

      // Calculate Final Rating
      let totalRating = 0;
      const targetQuestions = [
        'employee_self_rating',
        'hod_rating',
        'vigilance_rating',
        'hr_final_rating'
      ];

      // We assume strict 4 stages for divisor, or we can count found ratings. 
      // Prompt says: Final Rating = (Self + HOD + Vigilance + HR) / 4
      targetQuestions.forEach(qId => {
        let val = 0;
        // Find in any stage (though specific stages hold specific questions)
        for (const s of review.stages) {
          const ans = s.answers.find(a => a.questionId === qId);
          if (ans && ans.value) {
            val = Number(ans.value) || 0;
            break;
          }
        }
        totalRating += val;
      });

      review.finalRating = totalRating / 4;

      // UPDATE PROFILE RATING
      try {
        const employeeDoc = await User.findById(review.employee);
        if (employeeDoc) {
          if (!employeeDoc.performance) employeeDoc.performance = {};
          employeeDoc.performance.currentRating = review.finalRating;
          if (!employeeDoc.performance.ratingHistory) employeeDoc.performance.ratingHistory = [];
          employeeDoc.performance.ratingHistory.push({
            cycle: review.periodLabel || review.title,
            rating: review.finalRating,
            assessedOn: new Date(),
          });
          await employeeDoc.save();
          console.log(`Updated profile rating for employee ${employeeDoc._id} to ${review.finalRating}`);
        }
      } catch (err) {
        console.error('Failed to update employee profile rating:', err);
      }

      // Auto-generate PDF on completion
      try {
        const { fileName, relativePath } = await generateReviewPdf(review);
        review.pdf = {
          fileName,
          path: relativePath,
          generatedAt: new Date(),
          generatedBy: user._id
        };
      } catch (pdfErr) {
        console.error('PDF Generation failed during finalization:', pdfErr);
        // We do not fail the request, just log it.
      }

      addTimelineEvent(review, 'system', 'completed', user, 'Review cycle completed. Final rating calculated.');
    } // End completion check

    // REMOVED: await moveWorkflowForward(review, req.user);
    const saved = await review.save();

    res.json({
      success: true,
      review: normalizeReviewResponse(saved),
    });
  } catch (error) {
    console.error('submitStageResponses error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to submit stage responses.',
    });
  }
};

const downloadReviewPdf = async (req, res) => {
  try {
    const review = await ReviewWorkflow.findById(req.params.id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found.',
      });
    }

    if (!review.pdf?.path) {
      return res.status(404).json({
        success: false,
        message: 'PDF not available for this review.',
      });
    }

    if (!canAccessReview(review, req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this PDF.',
      });
    }

    const absolutePath = path.join(__dirname, '..', 'uploads', review.pdf.path);
    return res.download(absolutePath, review.pdf.fileName);
  } catch (error) {
    console.error('downloadReviewPdf error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to download PDF.',
    });
  }
};

const assignStageReviewer = async (req, res) => {
  try {
    const { id, stageKey } = req.params;
    const { assigneeId } = req.body;

    if (!assigneeId) {
      return res.status(400).json({
        success: false,
        message: 'Assignee is required.',
      });
    }

    const review = await ReviewWorkflow.findById(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found.',
      });
    }

    const stageIndex = findStageIndex(review, stageKey);
    if (stageIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'Stage not found.',
      });
    }

    const stage = review.stages[stageIndex];
    if (stage.key === 'employee') {
      return res.status(400).json({
        success: false,
        message: 'Employee stage does not support reassignment.',
      });
    }

    const stageDepartmentId = getStageDepartmentId(review, stage);
    if (!stageDepartmentId) {
      return res.status(400).json({
        success: false,
        message: 'Stage department is not configured yet.',
      });
    }

    const userDeptId = getUserDepartmentId(req.user);
    const canAssign =
      isAdminUser(req.user) ||
      (userDeptId && stageDepartmentId === userDeptId) ||
      matchesNamedStageDepartment(stageKey, req.user);

    if (!canAssign) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to assign this stage.',
      });
    }

    const assignee = await User.findById(assigneeId).populate('departmentId', 'name');
    if (!assignee) {
      return res.status(404).json({
        success: false,
        message: 'Assignee not found.',
      });
    }

    const assigneeDeptId = getUserDepartmentId(assignee);
    if (!assigneeDeptId || assigneeDeptId !== stageDepartmentId) {
      return res.status(400).json({
        success: false,
        message: 'Assignee must belong to the stage department.',
      });
    }

    stage.assignedUser = assignee._id;
    stage.assignedUserName = formatUserName(assignee);
    review.markModified('stages');
    addTimelineEvent(
      review,
      stageKey,
      'assignee_updated',
      req.user,
      `Assigned to ${stage.assignedUserName}`
    );

    await review.save();

    res.json({
      success: true,
      review: normalizeReviewResponse(review),
    });
  } catch (error) {
    console.error('assignStageReviewer error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to assign reviewer.',
    });
  }
};



const initiateReviewCycle = async (req, res) => {
  try {
    const { scope, targetId, periodLabel } = req.body;

    // Allow Admin or HR to initiate, but process is "HR Initiated"
    if (!isAdminUser(req.user) && !matchesNamedStageDepartment('hr', req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Only HR or Admin can initiate review cycles.',
      });
    }

    let query = {};
    if (scope === 'department' && targetId) {
      query.departmentId = targetId;
    }

    // Fix: Deep populate departmentId -> hodId to ensure correct stage assignment
    const eligibleUsers = await User.find(query)
      .populate({
        path: 'departmentId',
        populate: { path: 'hodId', select: 'firstName lastName email' }
      });

    if (!eligibleUsers.length) {
      return res.status(404).json({ success: false, message: 'No eligible employees found.' });
    }

    let createdCount = 0;
    const errors = [];
    const actualPeriodLabel = periodLabel || new Date().getFullYear().toString();

    const results = await Promise.all(eligibleUsers.map(async (employee) => {
      if (!employee.departmentId) {
        return { success: false, error: `Skipped ${employee.email}: No department assigned.` };
      }

      try {
        // Check existing
        const existing = await ReviewWorkflow.findOne({
          employee: employee._id,
          periodLabel: actualPeriodLabel,
          status: { $in: ['in_progress', 'draft', 'waiting'] }
        });

        if (existing) return { success: false, skipped: true };

        // Generate stages - naive approach per user to ensure clean state, 
        // data volume is low enough that parallel DB writes are the main speedup needed.
        const stages = await buildStageInstances(employee.departmentId);

        await ReviewWorkflow.create({
          title: `Performance Review - ${actualPeriodLabel}`,
          periodLabel: actualPeriodLabel,
          employee: employee._id,
          employeeSnapshot: {
            fullName: `${employee.firstName} ${employee.lastName}`,
            designation: employee.designation || '',
            departmentName: employee.departmentId.name,
          },
          department: employee.departmentId._id,
          currentStageKey: 'employee',
          stages: stages,
          createdBy: req.user._id,
          status: 'in_progress',
          timeline: [{
            action: 'cycle_initiated',
            actor: req.user._id,
            actorName: 'HR Department',
            at: new Date(),
            message: 'HR Department initiated review cycle.'
          }],
        });
        return { success: true };
      } catch (err) {
        console.error(`Failed to create review for ${employee.email}:`, err);
        return { success: false, error: `Failed for ${employee.email}: ${err.message}` };
      }
    }));

    for (const res of results) {
      if (res.success) createdCount++;
      if (res.error) errors.push(res.error);
    }

    res.json({
      success: true,
      message: `Review cycle initiated. Created ${createdCount} reviews.`,
      errors: errors.length ? errors : undefined,
    });

  } catch (error) {
    console.error('initiateReviewCycle error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to initiate review cycle.',
    });
  }
};

module.exports = {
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
};
