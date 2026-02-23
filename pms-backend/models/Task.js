const mongoose = require("mongoose");

const TaskSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    description: { type: String },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium",
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Use User model for both managers and employees
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    kraId: { type: mongoose.Schema.Types.ObjectId, ref: "KRA" },
    kpiId: { type: mongoose.Schema.Types.ObjectId, ref: "KPI" },
    kpiSnapshotName: { type: String },
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },
    reviewStatus: {
      type: String,
      enum: ['Not Required', 'Awaiting', 'Approved', 'Rejected', 'Reassigned'],
      default: 'Not Required',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    reviewComment: { type: String },
    reviewAction: { type: String, enum: ['approve', 'reject', 'reassign', null], default: null },
    dueDate: { type: Date },
    initialDueDate: { type: Date },
    attachments: [
      {
        name: { type: String },
        url: { type: String },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    comments: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        comment: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    timeEntries: [
      {
        startedAt: { type: Date },
        endedAt: { type: Date },
        durationSeconds: { type: Number, default: 0 },
        pauseReason: { type: String },
      },
    ],
    activeTimer: {
      isRunning: { type: Boolean, default: false },
      startedAt: { type: Date },
    },
    totalTrackedSeconds: { type: Number, default: 0 },
    approvalStatus: {
      type: String,
      enum: ['Not Required', 'Pending', 'Approved', 'Reassigned'],
      default: 'Not Required',
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    reassignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reassignedAt: { type: Date },
    hodCompletionLocked: { type: Boolean, default: false },
    hodCompletionLockedAt: { type: Date },
    hodCompletionLockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Task", TaskSchema);
