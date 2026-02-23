const mongoose = require("mongoose");

const ChangeSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const ProfileUpdateLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    employeeCode: { type: String, required: true },
    employeeName: { type: String },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    departmentName: { type: String },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedByName: { type: String },
    updatedByRole: { type: String },
    changes: { type: [ChangeSchema], default: [] },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

ProfileUpdateLogSchema.index({ departmentId: 1, createdAt: -1 });
ProfileUpdateLogSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("ProfileUpdateLog", ProfileUpdateLogSchema);

