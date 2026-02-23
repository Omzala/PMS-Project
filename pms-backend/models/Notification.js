const mongoose = require("mongoose");

const NotificationSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    portal: {
      type: String,
      enum: ["employee", "hod", "admin"],
      required: true,
    },
    key: {
      type: String,
      required: true,
    },
    type: { type: String, required: true },
    category: { type: String, default: "General" },
    title: { type: String, required: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

NotificationSchema.index({ owner: 1, portal: 1, timestamp: -1 });
NotificationSchema.index({ owner: 1, key: 1 }, { unique: true });

module.exports = mongoose.model("Notification", NotificationSchema);
