const mongoose = require("mongoose");

const KRAssignmentSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    kraId: { type: mongoose.Schema.Types.ObjectId, ref: "KRA", required: true },
    kraWeightage: { type: Number, min: 0, max: 100, required: true },
    dueDate: { type: Date },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    kpis: [
      {
        kpiId: { type: mongoose.Schema.Types.ObjectId, ref: "KPI", required: true },
        weightage: { type: Number, min: 0, max: 100, required: true },
        targetValue: { type: String },
        targetUnit: { type: String },
        targetNotes: { type: String },
      },
    ],
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("KRAssignment", KRAssignmentSchema);

