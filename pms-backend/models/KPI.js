const mongoose = require("mongoose");

const KPISchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    description: { type: String },
    weightage: { type: Number, required: true },
    kraId: { type: mongoose.Schema.Types.ObjectId, ref: "KRA" },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    currentValue: { type: Number, default: 0 },
    progress: { type: Number, default: 0 },
    status: { type: String, enum: ['Not Started', 'In Progress', 'Completed'], default: 'Not Started' },
  },
  { timestamps: true }
);

module.exports = mongoose.model("KPI", KPISchema);
