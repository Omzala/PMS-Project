const mongoose = require('mongoose');

const TaskDueDateHistorySchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    previousDueDate: {
      type: Date,
      required: true,
    },
    newDueDate: {
      type: Date,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

TaskDueDateHistorySchema.index({ taskId: 1, changedAt: -1 });

module.exports = mongoose.model('TaskDueDateHistory', TaskDueDateHistorySchema);
