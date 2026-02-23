const mongoose = require("mongoose");

const DepartmentSchema = new mongoose.Schema(
  {
    departmentNumber: { type: Number, unique: true, index: true },
    name: { type: String, required: true, unique: true },
    code: { type: String },
    description: { type: String },
    hodId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active"
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Department", DepartmentSchema);
