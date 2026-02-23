const TaskDueDateHistory = require('../models/TaskDueDateHistory');

// POST /api/task-due-history
const logDueDateChange = async (req, res) => {
  try {
    const { taskId, previousDueDate, newDueDate } = req.body;

    if (!taskId || !previousDueDate || !newDueDate) {
      return res.status(400).json({
        success: false,
        message: 'taskId, previousDueDate and newDueDate are required',
      });
    }

    const entry = await TaskDueDateHistory.create({
      taskId,
      previousDueDate,
      newDueDate,
      changedBy: req.user?._id,
    });

    res.status(201).json({ success: true, entry });
  } catch (error) {
    console.error('Error logging due date change:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/task-due-history/:taskId/latest
const getLatestDueDateChange = async (req, res) => {
  try {
    const { taskId } = req.params;
    if (!taskId) {
      return res.status(400).json({ success: false, message: 'taskId is required' });
    }

    const latestEntry = await TaskDueDateHistory.findOne({ taskId })
      .sort({ changedAt: -1 })
      .lean();

    res.json({
      success: true,
      entry: latestEntry,
    });
  } catch (error) {
    console.error('Error fetching due date change:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  logDueDateChange,
  getLatestDueDateChange,
};
