// checkUsers.js
const mongoose = require("mongoose");
const User = require("./models/User");
require("dotenv").config();

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const users = await User.find({}, { email: 1, passwordHash: 1 });
    console.log("\n✅ Users found in database:\n");
    console.log(users);
  } catch (err) {
    console.error("❌ Error:", err);
  } finally {
    process.exit(0);
  }
})();
