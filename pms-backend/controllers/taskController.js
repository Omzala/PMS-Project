const Task = require('../models/Task');

const ensureInitialDueDate = async (task) => {
  if (!task || task.initialDueDate || !task.dueDate) return task;
  task.initialDueDate = task.dueDate;
  try {
    await task.save();
  } catch (error) {
    console.error('Failed to backfill initialDueDate for task', task._id, error);
  }
  return task;
};

// @desc    Get all tasks
// @route   GET /api/tasks
// @access  Private
const getTasks = async (req, res) => {
  try {
    let query = {};

    // Filter by assigned user if specified
    if (req.query.userId) {
      query.assignedTo = req.query.userId;
    }

    const tasks = await Task.find(query)
      .populate('kpiId', 'title')
      .populate('assignedTo', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName')
      .populate('comments.userId', 'firstName lastName')
      .sort({ createdAt: -1 });

    await Promise.all(tasks.map(ensureInitialDueDate));

    res.json({
      success: true,
      count: tasks.length,
      tasks
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get task by ID
// @route   GET /api/tasks/:id
// @access  Private
const getTaskById = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('kpiId', 'title')
      .populate('assignedTo', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName')
      .populate('comments.userId', 'firstName lastName');

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    await ensureInitialDueDate(task);

    res.json({
      success: true,
      task
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create new task
// @route   POST /api/tasks
// @access  Private
const createTask = async (req, res) => {
  try {
    const payload = {
      ...req.body,
      assignedBy: req.user._id,
    };

    if (payload.dueDate && !payload.initialDueDate) {
      payload.initialDueDate = payload.dueDate;
    }

    const task = await Task.create(payload);

    const populatedTask = await Task.findById(task._id)
      .populate('kpiId', 'title')
      .populate('assignedTo', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName');

    res.status(201).json({
      success: true,
      task: populatedTask
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update task
// @route   PUT /api/tasks/:id
// @access  Private
const updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const payload = { ...req.body, updatedAt: Date.now() };

    if (Object.prototype.hasOwnProperty.call(payload, 'initialDueDate')) {
      delete payload.initialDueDate;
    }

    if (!task.initialDueDate && task.dueDate) {
      payload.initialDueDate = task.dueDate;
    }

    const updatedTask = await Task.findByIdAndUpdate(
      req.params.id,
      payload,
      { new: true, runValidators: true }
    )
      .populate('kpiId', 'title')
      .populate('assignedTo', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName')
      .populate('comments.userId', 'firstName lastName');

    await ensureInitialDueDate(updatedTask);

    res.json({
      success: true,
      task: updatedTask
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete task
// @route   DELETE /api/tasks/:id
// @access  Private
const deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    await task.deleteOne();

    res.json({
      success: true,
      message: 'Task removed'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Add comment to task
// @route   POST /api/tasks/:id/comments
// @access  Private
const addComment = async (req, res) => {
  try {
    const { comment } = req.body;

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    task.comments.push({
      userId: req.user._id,
      comment,
      createdAt: Date.now()
    });

    await task.save();

    const updatedTask = await Task.findById(task._id)
      .populate('kpiId', 'title')
      .populate('assignedTo', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName')
      .populate('comments.userId', 'firstName lastName');

    await ensureInitialDueDate(updatedTask);

    res.json({
      success: true,
      task: updatedTask
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get tasks by user
// @route   GET /api/tasks/user/:userId
// @access  Private
const getTasksByUser = async (req, res) => {
  try {
    const tasks = await Task.find({ assignedTo: req.params.userId })
      .populate('kpiId', 'title')
      .populate('assignedTo', 'firstName lastName email')
      .populate('assignedBy', 'firstName lastName')
      .sort({ createdAt: -1 });

    await Promise.all(tasks.map(ensureInitialDueDate));

    res.json({
      success: true,
      count: tasks.length,
      tasks
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
  addComment,
  getTasksByUser
};
