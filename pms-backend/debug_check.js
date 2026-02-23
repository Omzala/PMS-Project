require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const User = require('./models/User');
const Department = require('./models/Department');
const Role = require('./models/Role');

const logFile = 'debug_result.txt';
const log = (msg) => {
    console.log(msg);
    fs.appendFileSync(logFile, (typeof msg === 'object' ? JSON.stringify(msg, null, 2) : msg) + '\n');
};

// Connect to DB
const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
    }
};

const checkData = async () => {
    fs.writeFileSync(logFile, ''); // Clear file
    await connectDB();

    try {
        // 1. List all Departments
        log('\n--- ALL DEPARTMENTS ---');
        const depts = await Department.find({});
        depts.forEach(d => {
            log(`Name: '${d.name}', Code: '${d.code}', ID: ${d._id}`);
        });

        // 2. Check the specific user from the logs
        log('\n--- TARGET USER ---');
        const targetUserId = '6914786ae438d80335447efb';
        const user = await User.findById(targetUserId).populate('departmentId').populate('roleId');
        if (user) {
            log(`User Found: ${user.firstName} ${user.lastName}`);
            log(`Role: ${user.roleId?.name}`);
            log(`Department Info: ${user.departmentId?._id}`);
            log(`Department Name (Raw): '${user.departmentId?.name}'`);
        } else {
            log('User not found with ID: ' + targetUserId);
        }

    } catch (err) {
        log(err);
    } finally {
        mongoose.connection.close();
        process.exit();
    }
};

checkData();
