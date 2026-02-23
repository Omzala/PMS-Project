const mongoose = require("mongoose");

const RoleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    description: { type: String },
    level: { type: Number, default: 0 },
    permissions: [{ type: String }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Role", RoleSchema);