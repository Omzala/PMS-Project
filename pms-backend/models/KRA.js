const mongoose = require("mongoose");

const KRASchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    description: { type: String },
    weightage: { type: Number, min: 0, max: 100, default: 0 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("KRA", KRASchema);
