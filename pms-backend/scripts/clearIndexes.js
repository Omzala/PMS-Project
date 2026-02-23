/**
 * scripts/clearIndexes.js
 * 
 * 🧹 This script removes duplicate or obsolete indexes from MongoDB collections.
 * Safe to run after schema cleanup.
 */

const mongoose = require("mongoose");
require("dotenv").config();

// ✅ Load all models so indexes are known
require("../models");

async function clearIndexes() {
  try {
    console.log("🚀 Connecting to MongoDB...");
    await mongoose.connect(process.env.MONGODB_URI);

    const collections = [
      "departments",
      "roles",
      "kras",
      "kpis",
      "tasks",
      "users",
    ];

    for (const name of collections) {
      const collection = mongoose.connection.collection(name);
      console.log(`\n🧩 Checking indexes for: ${name}`);

      // Show existing indexes
      const indexes = await collection.indexes();
      console.log("🔍 Existing indexes:", indexes.map(i => i.name));

      // Drop all except _id_ (the default index)
      for (const index of indexes) {
        if (index.name !== "_id_") {
          console.log(`🗑️ Dropping index: ${index.name}`);
          await collection.dropIndex(index.name);
        }
      }

      console.log(`✅ Cleared indexes for: ${name}`);
    }

    console.log("\n✨ Done! Collections will rebuild correct indexes on next server start.");
  } catch (err) {
    console.error("❌ Error clearing indexes:", err);
  } finally {
    await mongoose.disconnect();
    console.log("🔌 MongoDB connection closed.");
  }
}

clearIndexes();