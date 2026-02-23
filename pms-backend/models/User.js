const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const AttendanceRecordSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: ["present", "late", "absent", "on_leave"],
      default: "present",
    },
    checkIn: { type: String, default: "-" },
    checkOut: { type: String, default: "-" },
  },
  { _id: false }
);

const OutOfOfficeSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    startDate: { type: Date },
    endDate: { type: Date },
    note: { type: String },
  },
  { _id: false }
);

const RatingBreakdownSchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    rating: { type: Number, min: 0, max: 5, default: 0 },
  },
  { _id: false }
);

const GoalCommentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    message: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const GoalSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String },
    category: { type: String },
    status: {
      type: String,
      enum: ["not_started", "in_progress", "completed", "on_hold", "overdue"],
      default: "not_started",
    },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    targetDate: { type: Date },
    keyResults: [
      {
        name: { type: String },
        progress: { type: Number, min: 0, max: 100, default: 0 },
      },
    ],
    managerApproval: {
      status: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
      },
      decidedAt: { type: Date },
      decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      comment: { type: String },
    },
    comments: [GoalCommentSchema],
  },
  { timestamps: true }
);

const UpcomingReviewSchema = new mongoose.Schema(
  {
    cycle: { type: String },
    scheduledDate: { type: Date },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    notes: { type: String },
  },
  { _id: false }
);

const AvailabilitySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["available", "out_of_office", "busy", "on_leave"],
      default: "available",
    },
    startDate: { type: Date },
    endDate: { type: Date },
    reason: { type: String },
    backupContact: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { _id: false }
);

const UserSchema = new mongoose.Schema(
  {
    employeeCode: { type: String, required: true, unique: true },
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String },
    passwordHash: { type: String, required: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: "Role", required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    designation: { type: String },
    workType: { 
      type: String, 
      enum: ["Full-time", "Part-time", "Contract"], 
      default: "Full-time" 
    },
    joinedAt: { type: Date },
    status: { 
      type: String, 
      enum: ["Active", "Inactive", "On Leave"], 
      default: "Active" 
    },
    readNotifications: [{ type: String }],
    personalInfo: {
      employeeCode: { type: String },
      fullName: { type: String },
      roleTitle: { type: String },
      department: { type: String },
      reportingManager: { type: String },
      joiningDate: { type: Date },
      workLocation: { type: String },
      gender: { type: String },
      bio: { type: String },
    },
    contactInfo: {
      email: { type: String },
      phone: { type: String },
      alternatePhone: { type: String },
      address: { type: String },
      emergencyContact: {
        name: { type: String },
        relationship: { type: String },
        phone: { type: String },
      },
    },
    performance: {
      currentRating: { type: Number, default: 0 },
      ratingBreakdown: { type: [RatingBreakdownSchema], default: [] },
      ratingHistory: [
        {
          cycle: { type: String },
          rating: { type: Number, min: 0, max: 5 },
          assessedOn: { type: Date },
        },
      ],
      goalsCompleted: { type: Number, default: 0 },
      totalGoals: { type: Number, default: 0 },
      feedback: { type: String },
      achievements: { type: [String], default: [] },
      goals: { type: [GoalSchema], default: [] },
      upcomingReviews: { type: [UpcomingReviewSchema], default: [] },
    },
    attendance: {
      recentAttendance: {
        type: [AttendanceRecordSchema],
        default: [],
      },
      summary: {
        present: { type: Number, default: 0 },
        late: { type: Number, default: 0 },
        absent: { type: Number, default: 0 },
        presentDays: { type: Number, default: 0 },
        absentDays: { type: Number, default: 0 },
        lateArrivals: { type: Number, default: 0 },
        leaveBalance: { type: Number, default: 0 },
        currentStreak: { type: Number, default: 0 },
      },
    },
    availability: {
      type: AvailabilitySchema,
      default: () => ({
        status: "available",
      }),
    },
    settings: {
      profile: {
        avatar: { type: String, default: null },
        outOfOffice: {
          type: OutOfOfficeSchema,
          default: () => ({}),
        },
      },
      notifications: {
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
        push: { type: Boolean, default: true },
      },
      preferences: {
        theme: { type: String, enum: ["light", "dark", "system"], default: "system" },
        language: { type: String, default: "en" },
        workMode: { type: String, enum: ["onsite", "remote", "hybrid"], default: "onsite" },
      },
      account: {
        language: { type: String, default: "en" },
        timezone: { type: String, default: "UTC" },
        emailPreferences: {
          type: [String],
          default: ["system", "reviews", "feedback"],
        },
      },
      security: {
        twoFactorEnabled: { type: Boolean, default: false },
        passwordUpdatedAt: { type: Date },
      },
      employee: {
        profile: {
          bio: { type: String, default: "" },
          skills: { type: [String], default: [] },
          careerAspirations: { type: String, default: "" },
        },
        notifications: {
          reviewReminders: { type: Boolean, default: true },
          feedbackAlerts: { type: Boolean, default: true },
          managerUpdates: { type: Boolean, default: true },
        },
      },
      manager: {
        teamVisibility: {
          type: String,
          enum: ["team_public", "manager_only"],
          default: "manager_only",
        },
        reviewManagement: {
          autoReminders: { type: Boolean, default: true },
          escalationDays: { type: Number, default: 3 },
        },
        feedbackAnonymity: {
          type: String,
          enum: ["anonymous", "partial", "visible"],
          default: "anonymous",
        },
        notifications: {
          reviewSubmissions: { type: Boolean, default: true },
          feedbackRequests: { type: Boolean, default: true },
          goalUpdates: { type: Boolean, default: true },
        },
      },
    },
  },
  { timestamps: true }
);

// Hash password before saving
UserSchema.pre("save", async function (next) {
  if (!this.isModified("passwordHash")) return next();
  
  // Check if password is already hashed (bcrypt format)
  if (this.passwordHash.startsWith("$2b$") || this.passwordHash.startsWith("$2a$")) {
    return next();
  }
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
    next();
  } catch (error) {
    next(error);
  }
});

const ensureProfileSections = (userDoc) => {
  if (!userDoc) return;

  if (!userDoc.personalInfo) {
    userDoc.personalInfo = {};
  }
  if (!userDoc.personalInfo.employeeCode && userDoc.employeeCode) {
    userDoc.personalInfo.employeeCode = userDoc.employeeCode;
  }
  if (!userDoc.personalInfo.fullName) {
    const parts = [userDoc.firstName, userDoc.lastName].filter(Boolean);
    if (parts.length) {
      userDoc.personalInfo.fullName = parts.join(" ");
    }
  }
  if (!userDoc.personalInfo.roleTitle && userDoc.designation) {
    userDoc.personalInfo.roleTitle = userDoc.designation;
  }

  if (!userDoc.contactInfo) {
    userDoc.contactInfo = {};
  }
  if (!userDoc.contactInfo.email && userDoc.email) {
    userDoc.contactInfo.email = userDoc.email;
  }
  if (!userDoc.contactInfo.phone && userDoc.phone) {
    userDoc.contactInfo.phone = userDoc.phone;
  }
};

UserSchema.pre("save", function (next) {
  ensureProfileSections(this);
  next();
});

// Method to compare password
UserSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.passwordHash);
};

// Virtual for full name
UserSchema.virtual("fullName").get(function () {
  return `${this.firstName} ${this.lastName}`;
});

// Ensure virtuals are included in JSON
UserSchema.set("toJSON", { virtuals: true });
UserSchema.set("toObject", { virtuals: true });

module.exports = mongoose.model("User", UserSchema);
