require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const User = require("./models/User"); // adjust if path differs

(async () => {
  try {
    console.log("⏳ Connecting to MongoDB...");
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ Connected to MongoDB");

    const users = await User.find({});
    console.log(`Found ${users.length} users.`);

    for (const user of users) {
      // skip already-hashed users
      if (user.passwordHash && user.passwordHash.startsWith("$2b$")) {
        console.log(`🔹 ${user.email} already hashed. Skipping.`);
        continue;
      }

      // hash the current plaintext password
      const plainPassword = user.passwordHash || "password123";
      const hashed = await bcrypt.hash(plainPassword, 10);

      user.passwordHash = hashed;
      await user.save();

      console.log(`✅ ${user.email} password hashed`);
    }

    console.log("🎉 All user passwords are now bcrypt-hashed!");
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("❌ Error hashing passwords:", err);
    process.exit(1);
  }
})();
