// backend/controllers/authController.js
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Role = require("../models/Role"); // ✅ include to get role name

const JWT_SECRET = process.env.JWT_SECRET || "supersecretkey";

exports.signIn = async (req, res) => {
  try {
    console.log("🟢 Sign-in attempt:", req.body);

    const { email, password } = req.body;

    // ✅ Find user and populate their role
    const user = await User.findOne({ email: email.toLowerCase() })
      .populate("roleId", "name")
      .populate("departmentId", "name code")
      .lean();

    console.log("🔍 User lookup result:", user ? user.email : "Not found");

    if (!user)
      return res
        .status(401)
        .json({ message: "Invalid email or password" });

    // ✅ Compare plain password with hashed value
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    console.log("🔒 Password compare result:", isMatch);

    if (!isMatch)
      return res
        .status(401)
        .json({ message: "Invalid email or password" });

    // ✅ Include role name in token
    const tokenPayload = {
      id: String(user._id),
      email: user.email,
      role: user.roleId?.name || null,
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: "8h" });

    // ✅ Build response user object (safe, excluding password)
    const { passwordHash, ...userSafe } = user;
    const roleName =
      user.roleId && typeof user.roleId === "object"
        ? user.roleId.name
        : user.roleId;
    const department =
      user.departmentId && typeof user.departmentId === "object"
        ? {
            _id: user.departmentId._id || null,
            name: user.departmentId.name || null,
            code: user.departmentId.code || null,
          }
        : null;

    console.log("✅ Token generated:", tokenPayload);

    // ✅ Send complete response
    return res.json({
      token,
      user: {
        ...userSafe,
        role: roleName || null,
        department,
      },
    });
  } catch (error) {
    console.error("❌ Sign-in error:", error);
    return res
      .status(500)
      .json({ message: "Server error", error: error.message });
  }
};
