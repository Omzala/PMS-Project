const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

require('../models');

const Department = mongoose.model('Department');
const User = mongoose.model('User');

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const departments = await Department.find()
      .populate('hodId', 'firstName lastName email departmentId roleId')
      .sort({ createdAt: -1 })
      .lean();

    for (const dept of departments) {
      const hod = dept.hodId;
      if (!hod) {
        console.log(`⚠️  Department ${dept.name} has no assigned HOD.`);
        continue;
      }

      const hodDept = hod.departmentId?.toString();
      const matches = hodDept === dept._id.toString();
      console.log(
        `${matches ? '✅' : '❌'} ${dept.name} -> HOD ${hod.firstName} ${hod.lastName} (${hod.email}) [HOD dept: ${hodDept || 'none'}]`
      );
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Check failed:', error);
    process.exit(1);
  }
};

run();
