const Role = require('../models/Role');

const DEFAULT_ROLES = [
  {
    name: 'Admin',
    description: 'Full system access and control',
    level: 5,
    permissions: ['create', 'read', 'update', 'delete', 'approve', 'admin'],
  },
  {
    name: 'HOD',
    description: 'Head of Department',
    level: 4,
    permissions: ['create', 'read', 'update', 'delete', 'approve'],
  },
  {
    name: 'Associate HOD',
    description: 'Supports the Head of Department',
    level: 3,
    permissions: ['create', 'read', 'update', 'approve'],
  },
  {
    name: 'Manager',
    description: 'Department Manager',
    level: 3,
    permissions: ['create', 'read', 'update', 'approve'],
  },
  {
    name: 'Team Leader',
    description: 'Team Leader',
    level: 2,
    permissions: ['create', 'read', 'update'],
  },
  {
    name: 'Employee',
    description: 'Regular employee',
    level: 1,
    permissions: ['read', 'update'],
  },
];

const ensureDefaultRoles = async () => {
  try {
    for (const role of DEFAULT_ROLES) {
      const existing = await Role.findOne({ name: role.name });
      if (!existing) {
        await Role.create(role);
        console.log(`✅ Seeded missing role: ${role.name}`);
      }
    }
  } catch (error) {
    console.error('❌ Error ensuring default roles:', error);
  }
};

module.exports = ensureDefaultRoles;
