const mongoose = require("mongoose");

const QuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    label: { type: String, required: true },
    type: {
      type: String,
      enum: ["text", "textarea", "rating", "select", "boolean", "number"],
      default: "text",
    },
    helperText: { type: String },
    placeholder: { type: String },
    options: [{ type: String }],
    required: { type: Boolean, default: true },
    ratingScale: {
      min: { type: Number, default: 1 },
      max: { type: Number, default: 5 },
      step: { type: Number, default: 1 },
    },
  },
  { _id: false }
);

const AnswerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    value: mongoose.Schema.Types.Mixed,
    comment: { type: String },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const StageSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    description: { type: String },
    instructions: { type: String },
    status: {
      type: String,
      enum: ["locked", "pending", "in_progress", "completed"],
      default: "locked",
    },
    assignedDepartment: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    assignedDepartmentName: { type: String },
    assignedUser: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assignedUserName: { type: String },
    questions: { type: [QuestionSchema], default: [] },
    answers: { type: [AnswerSchema], default: [] },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    submittedByName: { type: String },
    submittedAt: { type: Date },
    submissionNote: { type: String },
  },
  { _id: false }
);

const TimelineEventSchema = new mongoose.Schema(
  {
    stageKey: { type: String },
    action: { type: String },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    actorName: { type: String },
    at: { type: Date, default: Date.now },
    message: { type: String },
  },
  { _id: false }
);

const ReviewWorkflowSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    periodLabel: { type: String },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    employeeSnapshot: {
      fullName: { type: String },
      designation: { type: String },
      departmentName: { type: String },
    },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    currentStageKey: { type: String, default: "employee" },
    stages: { type: [StageSchema], default: [] },
    status: {
      type: String,
      enum: ["draft", "in_progress", "waiting", "completed", "cancelled"],
      default: "in_progress",
    },
    timeline: { type: [TimelineEventSchema], default: [] },
    pdf: {
      fileName: { type: String },
      path: { type: String },
      generatedAt: { type: Date },
      generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    completedAt: { type: Date },
    finalRating: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ReviewWorkflowSchema.index({ employee: 1, status: 1 });
ReviewWorkflowSchema.index({ currentStageKey: 1, status: 1 });

module.exports = mongoose.model("ReviewWorkflow", ReviewWorkflowSchema);
