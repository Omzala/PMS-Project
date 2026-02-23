const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Task = require('../models/Task');
const KPI = require('../models/KPI');
const User = require('../models/User');
const { protect, manager } = require('../middleware/auth');

const populateTaskQuery = (query) =>
  query
    .populate('assignedTo', 'firstName lastName email employeeCode departmentId')
    .populate('kpiId', '_id title targetValue name')
    .populate('kraId', 'name title description');

const getPopulatedTaskById = (taskId) => populateTaskQuery(Task.findById(taskId));

const isTruthy = (value) => {
  if (typeof value === 'string') {
    return ['true', '1', 'yes'].includes(value.toLowerCase());
  }
  return Boolean(value);
};

const toObjectId = (value) => {
  if (!value) return null;
  try {
    return new mongoose.Types.ObjectId(String(value));
  } catch {
    return null;
  }
};

const resolveKpiSnapshotName = async (kpiId) => {
  if (!kpiId) return null;
  try {
    const doc = await KPI.findById(kpiId).select('name title').lean();
    if (!doc) return null;
    return doc.name || doc.title || null;
  } catch (error) {
    return null;
  }
};

const isTaskLocked = (task) => Boolean(task?.hodCompletionLocked);

const lockTaskForHodCompletion = (task, lockedBy) => {
  if (!task) return;
  task.hodCompletionLocked = true;
  task.hodCompletionLockedAt = task.hodCompletionLockedAt || new Date();
  if (lockedBy) {
    task.hodCompletionLockedBy = lockedBy;
  }
};

const isTaskAssignedToHod = async (task) => {
  if (!task?.assignedTo) return false;
  const assignee = await User.findById(task.assignedTo).populate('roleId', 'name');
  return assignee?.roleId?.name === 'HOD';
};

const finalizeRunningTimer = (task, reason = 'Paused timer') => {
  if (!task.activeTimer?.isRunning) {
    return null;
  }

  if (task.activeTimer.startedAt) {
    const now = new Date();
    const startedAt = new Date(task.activeTimer.startedAt);
    const durationSeconds = Math.max(1, Math.round((now - startedAt) / 1000));

    task.timeEntries = Array.isArray(task.timeEntries) ? task.timeEntries : [];
    task.timeEntries.push({
      startedAt,
      endedAt: now,
      durationSeconds,
      pauseReason: reason,
    });

    task.totalTrackedSeconds = (task.totalTrackedSeconds || 0) + durationSeconds;
  }

  task.activeTimer = { isRunning: false, startedAt: null };

  return task;
};

// GET /api/tasks - Get all tasks (with optional filters)
router.get('/', async (req, res) => {
  try {
    const { assignedTo, status, approvalStatus, departmentId, pendingApproval, kpiId, reviewStatus } = req.query;
    const filter = {};
    let assignees = assignedTo ? [assignedTo] : null;

    if (departmentId) {
      const departmentObjectId = toObjectId(departmentId);
      const departmentFilter = departmentObjectId ? { departmentId: departmentObjectId } : { departmentId };
      const departmentUserIds = await User.find(departmentFilter).distinct('_id');

      assignees = assignees
        ? assignees.filter((id) => departmentUserIds.some((deptId) => String(deptId) === String(id)))
        : departmentUserIds.map((id) => id.toString());

      if (!assignees.length) {
        return res.json({ success: true, count: 0, tasks: [] });
      }
    }

    if (assignees && assignees.length) {
      filter.assignedTo = assignees.length === 1 ? assignees[0] : { $in: assignees };
    }

    if (isTruthy(pendingApproval) && !status && !approvalStatus) {
      filter.status = 'Completed';
      filter.approvalStatus = 'Pending';
    }

    if (status) filter.status = status;
    if (approvalStatus) filter.approvalStatus = approvalStatus;
    if (kpiId) filter.kpiId = kpiId;
    if (reviewStatus) filter.reviewStatus = reviewStatus;

    const tasks = await populateTaskQuery(Task.find(filter).sort({ updatedAt: -1 }));

    res.json({ success: true, count: tasks.length, tasks });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/tasks/:id - Get single task
router.get('/:id', async (req, res) => {
  try {
    const task = await getPopulatedTaskById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.json(task);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/tasks - Create new task
router.post('/', async (req, res) => {
  try {
    // Map frontend field names to your schema field names
    const taskData = {
      name: req.body.title || req.body.name, // Support both title and name keys
      description: req.body.description,
      assignedTo: req.body.assignedTo,
      assignedBy: req.body.assignedBy,
      priority: req.body.priority || 'Medium',
      kraId: req.body.kraId,
      kpiId: req.body.relatedKpiId, // Map 'relatedKpiId' to 'kpiId'
      progress: typeof req.body.progress === 'number' ? req.body.progress : 0,
      status: req.body.status || 'Pending',
      dueDate: req.body.dueDate,
      approvalStatus: req.body.approvalStatus || 'Not Required',
      reviewStatus: req.body.reviewStatus || 'Not Required',
    };

    if (taskData.status === 'Completed') {
      taskData.progress = 100;
      taskData.approvalStatus = 'Pending';
      taskData.reviewStatus = 'Awaiting';
      taskData.approvedBy = null;
      taskData.approvedAt = null;
      taskData.reviewedBy = null;
      taskData.reviewedAt = null;
      taskData.reviewAction = null;
      taskData.reviewComment = null;
    }

    if (taskData.kpiId) {
      const snapshotName = await resolveKpiSnapshotName(taskData.kpiId);
      if (snapshotName) {
        taskData.kpiSnapshotName = snapshotName;
      }
    }

    const task = new Task(taskData);
    const savedTask = await task.save();

    // Populate the saved task before sending response
    const populatedTask = await getPopulatedTaskById(savedTask._id);

    res.status(201).json(populatedTask);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// PUT /api/tasks/:id - Update task
router.put('/:id', protect, async (req, res) => {
  try {
    const existingTask = await Task.findById(req.params.id);

    if (!existingTask) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const assignedToId = existingTask.assignedTo?.toString();
    const assignedById = existingTask.assignedBy?.toString();
    const isSelfAssignedTask = assignedToId && assignedById && assignedToId === assignedById;
    const isSelfApproved =
      isSelfAssignedTask &&
      existingTask.status === 'Completed' &&
      existingTask.approvalStatus === 'Approved';
    const requestUserId = req.user?._id ? req.user._id.toString() : null;
    const isSelfRequestor = Boolean(requestUserId && assignedToId && requestUserId === assignedToId);
    const isHodAssignee = await isTaskAssignedToHod(existingTask);

    if (isTaskLocked(existingTask)) {
      return res.status(403).json({
        message: 'Task completed by HOD cannot be edited.',
      });
    }

    if (existingTask.status === 'Completed' && isHodAssignee && !isTaskLocked(existingTask)) {
      lockTaskForHodCompletion(existingTask);
      await existingTask.save({ validateBeforeSave: false });
      return res.status(403).json({
        message: 'Task completed by HOD cannot be edited.',
      });
    }

    if (isSelfApproved && isSelfRequestor) {
      return res.status(403).json({
        message: 'Auto-approved personal tasks cannot be edited.',
      });
    }

    // Map field names for update as well
    const updateData = {};
    const titleValue = req.body.title || req.body.name;
    if (titleValue) updateData.name = titleValue;
    if (req.body.description !== undefined) updateData.description = req.body.description;
    if (req.body.assignedTo) updateData.assignedTo = req.body.assignedTo;
    if (req.body.assignedBy) updateData.assignedBy = req.body.assignedBy;
    if (req.body.priority) updateData.priority = req.body.priority;
    if (req.body.kraId !== undefined) updateData.kraId = req.body.kraId;
    if (req.body.relatedKpiId !== undefined) {
      updateData.kpiId = req.body.relatedKpiId;
    }
    if (req.body.status) updateData.status = req.body.status;
    if (req.body.progress !== undefined) updateData.progress = req.body.progress;
    if (req.body.dueDate) updateData.dueDate = req.body.dueDate;
    if (req.body.approvalStatus) updateData.approvalStatus = req.body.approvalStatus;

    const nextStatus = updateData.status || existingTask.status;

    if (nextStatus === 'Completed' && existingTask.activeTimer?.isRunning) {
      finalizeRunningTimer(existingTask, 'Auto-stopped on completion');
    }

    if (updateData.status === 'Completed') {
      updateData.progress = 100;
      updateData.approvalStatus = 'Pending';
      updateData.approvedBy = null;
      updateData.approvedAt = null;
      updateData.reviewStatus = 'Awaiting';
      updateData.reviewedBy = null;
      updateData.reviewedAt = null;
      updateData.reviewAction = null;
      updateData.reviewComment = null;
    }
    if (updateData.status && updateData.status !== 'Completed') {
      updateData.approvalStatus = 'Not Required';
      updateData.approvedBy = null;
      updateData.approvedAt = null;
      updateData.reviewStatus = 'Not Required';
      updateData.reviewedBy = null;
      updateData.reviewedAt = null;
      updateData.reviewAction = null;
      updateData.reviewComment = null;
      updateData.reassignedBy = null;
      updateData.reassignedAt = null;
    }

    if (updateData.kpiId) {
      const snapshotName = await resolveKpiSnapshotName(updateData.kpiId);
      if (snapshotName) {
        updateData.kpiSnapshotName = snapshotName;
      }
    }

    existingTask.set(updateData);

    if (isHodAssignee && nextStatus === 'Completed') {
      lockTaskForHodCompletion(existingTask, req.user?._id || existingTask.assignedTo);
    }

    await existingTask.save();
    const shouldFinalizeTimer =
      updateData.status === 'Completed' && existingTask.activeTimer?.isRunning;

    if (shouldFinalizeTimer) {
      finalizeRunningTimer(existingTask, 'Auto-stopped on completion');
    }

    existingTask.set(updateData);
    await existingTask.save();

    const task = await getPopulatedTaskById(existingTask._id);

    res.json(task);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// DELETE /api/tasks/:id - Delete task
router.delete('/:id', async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/tasks/:id/timer/start - start timer
router.post('/:id/timer/start', async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (isTaskLocked(task)) {
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    const isHodAssignee = await isTaskAssignedToHod(task);
    if (task.status === 'Completed' && isHodAssignee) {
      lockTaskForHodCompletion(task);
      await task.save({ validateBeforeSave: false });
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    if (task.activeTimer?.isRunning) {
      return res.status(400).json({ message: 'Timer already running for this task' });
    }

    const wasPending = (task.status || '').toLowerCase() === 'pending';

    task.activeTimer = {
      isRunning: true,
      startedAt: new Date(),
    };

    if (wasPending) {
      task.status = 'In Progress';
    }

    await task.save({ validateBeforeSave: false });
    const populatedTask = await getPopulatedTaskById(task._id);
    res.json(populatedTask);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// POST /api/tasks/:id/timer/pause - pause timer with reason
router.post('/:id/timer/pause', async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason) {
      return res.status(400).json({ message: 'Pause reason is required' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (isTaskLocked(task)) {
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    const isHodAssignee = await isTaskAssignedToHod(task);
    if (task.status === 'Completed' && isHodAssignee) {
      lockTaskForHodCompletion(task);
      await task.save({ validateBeforeSave: false });
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    if (!task.activeTimer?.isRunning) {
      return res.status(400).json({ message: 'Timer is not running' });
    }

    finalizeRunningTimer(task, reason);
    await task.save({ validateBeforeSave: false });
    const populatedTask = await getPopulatedTaskById(task._id);
    res.json(populatedTask);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// POST /api/tasks/:id/timer/stop - stop timer (optionally with reason)
router.post('/:id/timer/stop', async (req, res) => {
  try {
    const { reason } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (isTaskLocked(task)) {
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    const isHodAssignee = await isTaskAssignedToHod(task);
    if (task.status === 'Completed' && isHodAssignee) {
      lockTaskForHodCompletion(task);
      await task.save({ validateBeforeSave: false });
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    if (!task.activeTimer?.isRunning) {
      return res.status(400).json({ message: 'Timer is not running' });
    }

    finalizeRunningTimer(task, reason || 'Stopped timer');
    await task.save({ validateBeforeSave: false });
    const populatedTask = await getPopulatedTaskById(task._id);
    res.json(populatedTask);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// POST /api/tasks/:id/approve - approve completed task
router.post('/:id/review', protect, manager, async (req, res) => {
  try {
    const { action, assignedTo, comment } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (isTaskLocked(task)) {
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    const isHodAssignee = await isTaskAssignedToHod(task);
    if (task.status === 'Completed' && isHodAssignee) {
      lockTaskForHodCompletion(task);
      await task.save({ validateBeforeSave: false });
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    task.status = 'Completed';
    task.approvalStatus = 'Approved';
    task.reviewStatus = 'Approved';
    task.reviewAction = action || 'approve';
    task.reviewComment = comment || '';
    task.approvedBy = req.user._id;
    task.approvedAt = new Date();
    task.reviewedBy = req.user._id;
    task.reviewedAt = new Date();
    task.reassignedBy = null;
    task.reassignedAt = null;

    await task.save({ validateBeforeSave: false });
    const populatedTask = await getPopulatedTaskById(task._id);
    res.json(populatedTask);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// POST /api/tasks/:id/reassign - reassign task back to pending
router.post('/:id/reassign', protect, manager, async (req, res) => {
  try {
    const { assignedTo, progress, comments, kpiId, kpiName } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (isTaskLocked(task)) {
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    const isHodAssignee = await isTaskAssignedToHod(task);
    if (task.status === 'Completed' && isHodAssignee) {
      lockTaskForHodCompletion(task);
      await task.save({ validateBeforeSave: false });
      return res.status(403).json({ message: 'Task completed by HOD cannot be modified.' });
    }

    if (assignedTo) {
      task.assignedTo = assignedTo;
    }
    if (kpiId) {
      task.kpiId = kpiId;
    }

    const normalizedProgress =
      typeof progress === 'number' && Number.isFinite(progress) ? progress : 0;
    task.status = 'Pending';
    task.progress = normalizedProgress;
    task.approvalStatus = 'Reassigned';
    task.reviewStatus = 'Reassigned';
    task.reviewAction = 'reassign';
    task.reviewComment = comments || '';
    task.reviewedBy = null;
    task.reviewedAt = null;
    task.approvedBy = null;
    task.approvedAt = null;
    task.reassignedBy = req.user?._id || null;
    task.reassignedAt = new Date();
    if (task.kpiId) {
      let snapshotName = kpiName || task.kpiSnapshotName;
      if (!snapshotName) {
        snapshotName = await resolveKpiSnapshotName(task.kpiId);
      }
      if (snapshotName) {
        task.kpiSnapshotName = snapshotName;
      }
    } else if (kpiName) {
      task.kpiSnapshotName = kpiName;
    }

    await task.save({ validateBeforeSave: false });
    const populatedTask = await getPopulatedTaskById(task._id);
    res.json(populatedTask);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
