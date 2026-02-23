const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

// Explicitly load backend .env so MONGODB_URI is available when run from repo root
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const Department = require('../models/Department');
const User = require('../models/User');
const Counter = require('../models/Counter');
require('../models'); // ensure schemas registered

const padCode = (num) => `EMP${String(num).padStart(4, '0')}`;

const upsertCounter = async (name, value) => {
  await Counter.findOneAndUpdate(
    { _id: name },
    { $set: { seq: value } },
    { upsert: true }
  );
};

const run = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is not set. Check pms-backend/.env or your environment.');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    let deptSeq = 0;
    const departments = await Department.find().sort({ createdAt: 1 });
    for (const dept of departments) {
      if (!dept.departmentNumber) {
        deptSeq += 1;
        dept.departmentNumber = deptSeq;
        await dept.save();
        console.log(`Assigned departmentNumber ${deptSeq} to ${dept.name}`);
      } else {
        deptSeq = Math.max(deptSeq, dept.departmentNumber);
      }
    }
    await upsertCounter('department', deptSeq);
    console.log(`Department counter set to ${deptSeq}`);

    let employeeSeq = 0;
    const users = await User.find().sort({ createdAt: 1 });
    for (const user of users) {
      let updated = false;

      // Track the highest numeric suffix from existing employee codes (EMP####)
      if (user.employeeCode && /^EMP(\d+)$/.test(user.employeeCode)) {
        const [, num] = user.employeeCode.match(/^EMP(\d+)$/);
        employeeSeq = Math.max(employeeSeq, parseInt(num, 10));
      }

      if (!user.employeeCode || !/^EMP\d{4,}$/.test(user.employeeCode)) {
        employeeSeq += 1;
        user.employeeCode = padCode(employeeSeq);
        updated = true;
      }

      if (updated) {
        await user.save();
        console.log(`Updated ${user.email} -> ${user.employeeCode}`);
      }
    }
    await upsertCounter('employee', employeeSeq);
    console.log(`Employee counter set to ${employeeSeq}`);

    console.log('Backfill completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Backfill failed:', error);
    process.exit(1);
  }
};

run();
