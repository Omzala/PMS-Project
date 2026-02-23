const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const Role = require('../models/Role');
const Department = require('../models/Department');
const User = require('../models/User');

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/pms');
    console.log('✅ MongoDB Connected');
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
    process.exit(1);
  }
};

// Seed data
const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seed...\n');

    // Clear existing data
    console.log('🗑️  Clearing existing data...');
    await Role.deleteMany({});
    await Department.deleteMany({});
    await User.deleteMany({});
    console.log('✅ Existing data cleared\n');

    // Create Roles
    console.log('👥 Creating roles...');
    const roles = await Role.insertMany([
      {
        name: 'Admin',
        description: 'Full system access and control',
        permissions: ['create', 'read', 'update', 'delete', 'approve', 'admin'],
        level: 3
      },
      {
        name: 'HOD',
        description: 'Head of Department',
        permissions: ['create', 'read', 'update', 'delete', 'approve', 'admin'],
        level: 3
      },
      {
        name: 'Manager',
        description: 'Department Manager',
        permissions: ['create', 'read', 'update', 'approve'],
        level: 2
      },
      {
        name: 'Team Leader',
        description: 'Team Leader',
        permissions: ['create', 'read', 'update', 'approve'],
        level: 2
      },
      {
        name: 'Employee',
        description: 'Regular Employee',
        permissions: ['read', 'update'],
        level: 1
      }
    ]);
    console.log(`✅ Created ${roles.length} roles`);
    roles.forEach(role => console.log(`   - ${role.name} (Level ${role.level})`));
    console.log('');

    // Create Departments
    console.log('🏢 Creating departments...');
    const departments = await Department.insertMany([
      {
        name: 'Canada',
        description: 'Canada Operations',
        status: 'Active'
      },
      {
        name: 'UK',
        description: 'United Kingdom Operations',
        status: 'Active'
      },
      {
        name: 'USA',
        description: 'United States Operations',
        status: 'Active'
      },
      {
        name: 'India',
        description: 'India Operations',
        status: 'Active'
      },
      {
        name: 'Australia',
        description: 'Australia Operations',
        status: 'Active'
      }
    ]);
    console.log(`✅ Created ${departments.length} departments`);
    departments.forEach(dept => console.log(`   - ${dept.name}`));
    console.log('');

    // Create Admin User
    console.log('👤 Creating admin user...');
    const adminRole = roles.find(r => r.name === 'Admin');
    const canadaDept = departments.find(d => d.name === 'Canada');
    
    const adminPassword = await bcrypt.hash('Admin123!', 10);
    const adminUser = await User.create({
      employeeCode: 'ADMIN001',
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@kananinternational.com',
      passwordHash: adminPassword,
      phone: '1234567890',
      designation: 'System Administrator',
      departmentId: canadaDept._id,
      roleId: adminRole._id,
      dateOfJoining: new Date(),
      status: 'Active',
      workType: 'Full-time'
    });
    console.log('✅ Admin user created');
    console.log(`   Email: ${adminUser.email}`);
    console.log(`   Password: Admin123!`);
    console.log('');

    // Create Sample Manager
    console.log('👤 Creating sample manager...');
    const managerRole = roles.find(r => r.name === 'Manager');
    const managerPassword = await bcrypt.hash('Manager123!', 10);
    const managerUser = await User.create({
      employeeCode: 'MGR001',
      firstName: 'John',
      lastName: 'Manager',
      email: 'manager@kananinternational.com',
      passwordHash: managerPassword,
      phone: '1234567891',
      designation: 'Department Manager',
      departmentId: canadaDept._id,
      roleId: managerRole._id,
      managerId: adminUser._id,
      dateOfJoining: new Date(),
      status: 'Active',
      workType: 'Full-time'
    });
    console.log('✅ Manager user created');
    console.log(`   Email: ${managerUser.email}`);
    console.log(`   Password: Manager123!`);
    console.log('');

    // Create Sample Employee
    console.log('👤 Creating sample employee...');
    const employeeRole = roles.find(r => r.name === 'Employee');
    const employeePassword = await bcrypt.hash('Employee123!', 10);
    const employeeUser = await User.create({
      employeeCode: 'EMP001',
      firstName: 'Jane',
      lastName: 'Employee',
      email: 'employee@kananinternational.com',
      passwordHash: employeePassword,
      phone: '1234567892',
      designation: 'Software Developer',
      departmentId: canadaDept._id,
      roleId: employeeRole._id,
      managerId: managerUser._id,
      dateOfJoining: new Date(),
      status: 'Active',
      workType: 'Full-time'
    });
    console.log('✅ Employee user created');
    console.log(`   Email: ${employeeUser.email}`);
    console.log(`   Password: Employee123!`);
    console.log('');

    // Summary
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🎉 Database seeded successfully!\n');
    console.log('📊 Summary:');
    console.log(`   ✅ ${roles.length} roles created`);
    console.log(`   ✅ ${departments.length} departments created`);
    console.log(`   ✅ 3 test users created\n`);
    
    console.log('🔐 Test Credentials:');
    console.log('   Admin:');
    console.log('   Email: admin@kananinternational.com');
    console.log('   Password: Admin123!\n');
    console.log('   Manager:');
    console.log('   Email: manager@kananinternational.com');
    console.log('   Password: Manager123!\n');
    console.log('   Employee:');
    console.log('   Email: employee@kananinternational.com');
    console.log('   Password: Employee123!\n');
    
    console.log('💡 You can now:');
    console.log('   1. Start the server: npm start');
    console.log('   2. Test login at: http://localhost:3000/signin');
    console.log('   3. Use any of the test credentials above\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (error) {
    console.error('❌ Error seeding database:', error.message);
    console.error(error);
    process.exit(1);
  }
};

// Run seed
const runSeed = async () => {
  await connectDB();
  await seedDatabase();
  mongoose.connection.close();
  console.log('\n✅ Database connection closed');
  process.exit(0);
};

runSeed();