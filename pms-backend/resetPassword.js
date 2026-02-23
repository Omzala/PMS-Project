const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("./models/User");
require("dotenv").config();

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const email = "anil.goyal@company.com"; // existing user
    const plainPassword = "Anil123!"; // new password

    const passwordHash = await bcrypt.hash(plainPassword, 10);

    const user = await User.findOneAndUpdate(
      { email },
      { passwordHash },
      { new: true }
    );

    if (user) {
      console.log("✅ Password reset for:", user.email);
    } else {
      console.log("⚠️ User not found!");
    }

    console.log("🎉 Done! Try signing in with:");
    console.log("Email:", email);
    console.log("Password:", plainPassword);

    mongoose.disconnect();
  } catch (err) {
    console.error("❌ Error:", err);
  }
})();
