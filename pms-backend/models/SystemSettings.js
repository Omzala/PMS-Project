const mongoose = require("mongoose");

const ReviewTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    description: { type: String },
    sections: [
      {
        title: { type: String, required: true },
        fields: [
          {
            label: { type: String, required: true },
            type: {
              type: String,
              enum: ["text", "textarea", "rating", "select"],
              default: "text",
            },
            options: [{ type: String }],
            required: { type: Boolean, default: false },
          },
        ],
      },
    ],
  },
  { _id: false }
);

const SystemSettingsSchema = new mongoose.Schema(
  {
    company: {
      name: { type: String, default: "Kanan International" },
      adminEmail: { type: String, default: "admin@kanan.co" },
      logoUrl: { type: String, default: "" },
      timezone: { type: String, default: "UTC" },
    },
    performanceCycles: {
      enabled: { type: Boolean, default: true },
      selfReview: {
        startDate: { type: Date },
        endDate: { type: Date },
      },
      managerReview: {
        startDate: { type: Date },
        endDate: { type: Date },
      },
      cycleClose: { type: Date },
    },
    goalSettings: {
      employeeCanCreate: { type: Boolean, default: true },
      autoAlignment: { type: Boolean, default: false },
      goalTypes: {
        type: [String],
        default: ["Performance", "Development", "OKR"],
      },
    },
    reviewTemplates: {
      ratingScale: {
        min: { type: Number, default: 1 },
        max: { type: Number, default: 5 },
        labels: {
          type: [String],
          default: ["Poor", "Fair", "Good", "Very Good", "Excellent"],
        },
      },
      templates: { type: [ReviewTemplateSchema], default: [] },
    },
    feedback: {
      peerFeedbackEnabled: { type: Boolean, default: true },
      allowAnonymizedFeedback: { type: Boolean, default: true },
    },
    security: {
      enforceSSO: { type: Boolean, default: false },
      sessionTimeoutMinutes: { type: Number, default: 30 },
      allowedIPRanges: { type: [String], default: [] },
      dataExport: {
        allowManualExports: { type: Boolean, default: false },
        auditRecipients: { type: [String], default: [] },
      },
    },
    compliance: {
      gdprEnabled: { type: Boolean, default: true },
      dataRetentionDays: { type: Number, default: 365 },
      autoAnonymizeAfterDays: { type: Number, default: 90 },
      dataResidency: {
        type: String,
        enum: ["global", "eu", "us"],
        default: "global",
      },
      legalContacts: { type: [String], default: [] },
    },
    integrations: {
      hris: {
        provider: {
          type: String,
          enum: ["workday", "sap", "oracle", "none"],
          default: "none",
        },
        status: {
          type: String,
          enum: ["disconnected", "connected", "error"],
          default: "disconnected",
        },
        lastSyncAt: { type: Date },
        notes: { type: String, default: "" },
      },
    },
    notifications: {
      realTimeUpdates: { type: Boolean, default: true },
      digestFrequency: {
        type: String,
        enum: ["daily", "weekly", "off"],
        default: "weekly",
      },
    },
    analytics: {
      advancedInsights: { type: Boolean, default: false },
      anomalyDetection: { type: Boolean, default: false },
      exportFormats: {
        type: [String],
        default: ["pdf", "csv"],
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("SystemSettings", SystemSettingsSchema);
