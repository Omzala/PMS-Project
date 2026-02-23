const { validationResult } = require("express-validator");
const SystemSettings = require("../models/SystemSettings");
const User = require("../models/User");

const respondValidationErrors = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  return null;
};

const ensureSystemSettings = async () => {
  let settings = await SystemSettings.findOne();
  if (!settings) {
    settings = await SystemSettings.create({});
  }
  return settings;
};

const mergeDeep = (target = {}, source = {}) => {
  const output = { ...target };
  Object.keys(source).forEach((key) => {
    if (
      source[key] &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key])
    ) {
      output[key] = mergeDeep(target[key] || {}, source[key]);
    } else {
      output[key] = source[key];
    }
  });
  return output;
};

const safeUserSettings = (user) => {
  if (!user.settings) {
    user.settings = {};
  }
  user.settings.account = user.settings.account || {};
  user.settings.security = user.settings.security || {};
  user.settings.employee = user.settings.employee || {
    profile: {},
    notifications: {},
  };
  user.settings.manager = user.settings.manager || {
    reviewManagement: {},
    notifications: {},
  };
};

exports.getAdminSettings = async (req, res) => {
  try {
    const settings = await ensureSystemSettings();
    res.json(settings.toObject());
  } catch (error) {
    console.error("Get admin settings error:", error);
    res.status(500).json({ message: "Failed to load admin settings" });
  }
};

exports.updateAdminSettings = async (req, res) => {
  const validationError = respondValidationErrors(req, res);
  if (validationError) return;

  try {
    const updates = req.body || {};
    const settings = await ensureSystemSettings();
    Object.assign(settings, mergeDeep(settings.toObject(), updates));
    await settings.save();
    res.json(settings.toObject());
  } catch (error) {
    console.error("Update admin settings error:", error);
    res.status(500).json({ message: "Failed to update admin settings" });
  }
};

exports.getManagerSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("settings").lean();
    safeUserSettings(user);
    res.json(user.settings.manager);
  } catch (error) {
    console.error("Get manager settings error:", error);
    res.status(500).json({ message: "Failed to load manager settings" });
  }
};

exports.updateManagerSettings = async (req, res) => {
  const validationError = respondValidationErrors(req, res);
  if (validationError) return;

  try {
    const user = await User.findById(req.user._id);
    safeUserSettings(user);
    user.settings.manager = mergeDeep(user.settings.manager, req.body || {});
    user.markModified("settings");
    await user.save();
    res.json(user.settings.manager);
  } catch (error) {
    console.error("Update manager settings error:", error);
    res.status(500).json({ message: "Failed to update manager settings" });
  }
};

exports.getEmployeeSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("settings").lean();
    safeUserSettings(user);
    res.json(user.settings.employee);
  } catch (error) {
    console.error("Get employee settings error:", error);
    res.status(500).json({ message: "Failed to load employee settings" });
  }
};

exports.updateEmployeeSettings = async (req, res) => {
  const validationError = respondValidationErrors(req, res);
  if (validationError) return;

  try {
    const user = await User.findById(req.user._id);
    safeUserSettings(user);
    user.settings.employee = mergeDeep(user.settings.employee, req.body || {});
    user.markModified("settings");
    await user.save();
    res.json(user.settings.employee);
  } catch (error) {
    console.error("Update employee settings error:", error);
    res.status(500).json({ message: "Failed to update employee settings" });
  }
};

exports.getSharedSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("settings").lean();
    safeUserSettings(user);
    res.json({
      account: user.settings.account,
      security: user.settings.security,
    });
  } catch (error) {
    console.error("Get shared settings error:", error);
    res.status(500).json({ message: "Failed to load shared settings" });
  }
};

exports.updateSharedSettings = async (req, res) => {
  const validationError = respondValidationErrors(req, res);
  if (validationError) return;

  try {
    const user = await User.findById(req.user._id);
    safeUserSettings(user);
    if (req.body.account) {
      user.settings.account = mergeDeep(
        user.settings.account,
        req.body.account
      );
    }
    if (req.body.security) {
      user.settings.security = mergeDeep(
        user.settings.security,
        req.body.security
      );
    }
    user.markModified("settings");
    await user.save();
    res.json({
      account: user.settings.account,
      security: user.settings.security,
    });
  } catch (error) {
    console.error("Update shared settings error:", error);
    res.status(500).json({ message: "Failed to update shared settings" });
  }
};
