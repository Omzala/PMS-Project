const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

require('../models');

const Department = mongoose.model('Department');
const User = mongoose.model('User');
const Role = mongoose.model('Role');

const run = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const departments = await Department.find({ hodId: { $exists: true, $ne: null } });
    for (const dept of departments) {
      await User.updateOne(
        { _id: dept.hodId },
        { $set: { departmentId: dept._id } }
      );
      console.log(`🔄 Synced department ${dept.name} with HOD ${dept.hodId}`);
    }

    const hodRole = await Role.findOne({ name: 'HOD' });
    if (hodRole && hodRole.permissions?.includes('admin')) {
      hodRole.permissions = hodRole.permissions.filter((perm) => perm !== 'admin');
      await hodRole.save();
      console.log('🔧 Removed admin permission from HOD role');
    }

    console.log('🎉 Fix completed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Fix failed:', error);
    process.exit(1);
  }
};

run();
