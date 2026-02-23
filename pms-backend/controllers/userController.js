const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');
const Department = require('../models/Department');
const getNextSequence = require('../utils/getNextSequence');
const fs = require('fs');
const path = require('path');

const logToDebugFile = (message, data) => {
  const logPath = path.join(__dirname, '..', 'debug_error.log');
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] ${message}\n${data ? JSON.stringify(data, null, 2) : ''}\n-------------------\n`;

  try {
    fs.appendFileSync(logPath, logEntry);
  } catch (err) {
    console.error('Failed to write to debug log:', err);
  }
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneCharsRegex = /^\+?[0-9\s\-()]{2,20}$/;
const extractDigits = (value = '') => value.replace(/\D/g, '');

const buildUserLookupQuery = (identifier, authUser) => {
  if (!identifier || identifier === 'me') {
    if (!authUser?._id) {
      return null;
    }
    return { _id: authUser._id };
  }

  if (mongoose.Types.ObjectId.isValid(identifier)) {
    return { _id: identifier };
  }

  const lowered = typeof identifier === 'string' ? identifier.toLowerCase() : identifier;
  return {
    $or: [
      { employeeCode: identifier },
      { 'personalInfo.employeeCode': identifier },
      { email: lowered },
    ],
  };
};

/**
 * Generate unique employee code
 * Format: EMP + 4 digit number (e.g., EMP0001)
 */
const generateEmployeeIdentity = async () => {
  const sequence = await getNextSequence('employee');
  const employeeCode = `EMP${String(sequence).padStart(4, '0')}`;
  return { employeeCode };
};

/**
 * Auto-assign role based on designation
 * If no designation match, defaults to Employee role
 */
const autoAssignRole = async (designation) => {
  if (!designation) {
    const employeeRole = await Role.findOne({ name: 'Employee' });
    return employeeRole?._id;
  }

  const designationLower = designation.toLowerCase();

  // HOD roles
  if (designationLower.includes('head of department') || designationLower.includes('hod')) {
    const role = await Role.findOne({ name: 'HOD' });
    return role?._id;
  }

  // Manager roles
  if (designationLower.includes('manager')) {
    const role = await Role.findOne({ name: 'Manager' });
    return role?._id;
  }

  // Team Leader roles
  if (designationLower.includes('team leader') || designationLower.includes('lead')) {
    const role = await Role.findOne({ name: 'Team Leader' });
    return role?._id;
  }

  // Associate HOD roles
  if (designationLower.includes('associate hod') || designationLower.includes('associate head')) {
    const role = await Role.findOne({ name: 'Associate HOD' });
    return role?._id;
  }

  // Default to Employee role
  const employeeRole = await Role.findOne({ name: 'Employee' });
  return employeeRole?._id;
};

const isAdmin = (user) => {
  if (!user?.roleId) return false;
  const roleName = user.roleId.name ? user.roleId.name.toLowerCase() : '';
  const permissions = Array.isArray(user.roleId.permissions) ? user.roleId.permissions : [];

  // Check department name if populated
  const deptName = user.departmentId?.name ? user.departmentId.name.toLowerCase() : '';

  return (
    roleName === 'admin' ||
    roleName === 'hr' ||
    roleName === 'human resources' ||
    roleName === 'vigilance' ||
    deptName === 'hr' ||
    deptName === 'human resources' ||
    deptName === 'hr department' ||
    deptName === 'vigilance' ||
    deptName === 'vigilance department' ||
    permissions.includes('admin')
  );
};

const isHod = (user) => user?.roleId?.name === 'HOD';

const getUserDepartmentId = (user) => {
  if (!user?.departmentId) return null;
  if (typeof user.departmentId === 'string') return user.departmentId;
  if (user.departmentId._id) return user.departmentId._id.toString();
  return user.departmentId.toString();
};

const getManagedDepartmentIds = async (user) => {
  if (!user?._id) return [];
  const managed = await Department.find({ hodId: user._id }).distinct('_id');
  return managed.map((id) => id.toString());
};

const getAllowedDepartmentIdsForHod = async (user) => {
  const ids = new Set();
  const ownDepartment = getUserDepartmentId(user);
  if (ownDepartment) ids.add(ownDepartment.toString());
  const managed = await getManagedDepartmentIds(user);
  managed.forEach((id) => ids.add(id.toString()));
  return Array.from(ids);
};

const getRoleName = (user) => {
  if (!user || !user.roleId) return null;
  if (typeof user.roleId === 'string') return user.roleId;
  return user.roleId.name || null;
};

const getPermissions = (user) => {
  if (!user || !user.roleId) return [];
  if (Array.isArray(user.roleId.permissions)) {
    return user.roleId.permissions;
  }
  return [];
};

const hasPermission = (user, permission) => getPermissions(user).includes(permission);

const isAdminUser = (user) =>
  getRoleName(user) === 'HOD' || hasPermission(user, 'admin');

const isManagerUser = (user) =>
  ['HOD', 'Associate HOD', 'Team Leader'].includes(getRoleName(user)) ||
  hasPermission(user, 'approve');

const getDepartmentIdValue = (entity) => {
  const dept = entity?.departmentId;
  if (!dept) return null;
  if (typeof dept === 'object' && dept._id) {
    return dept._id.toString();
  }
  return dept.toString();
};

const sameDepartment = (target, actor) => {
  const targetDept = getDepartmentIdValue(target);
  const actorDept = getDepartmentIdValue(actor);
  return targetDept && actorDept && targetDept === actorDept;
};

const buildScopeQuery = (actor) => {
  if (!actor) return {};
  if (isAdminUser(actor)) return {};

  if (isManagerUser(actor)) {
    const deptId = getDepartmentIdValue(actor);
    if (!deptId) {
      const err = new Error('Department not assigned');
      err.statusCode = 403;
      throw err;
    }
    return { departmentId: deptId };
  }

  return { _id: actor._id };
};

const sameUser = (target, actor) => {
  const targetId = target?._id?.toString();
  const actorId = actor?._id?.toString();
  return targetId && actorId && targetId === actorId;
};

const canViewUserRecord = (target, actor) => {
  if (!target || !actor) return false;
  if (isAdminUser(actor)) return true;
  if (sameUser(target, actor)) return true;
  if (isManagerUser(actor) && sameDepartment(target, actor)) return true;
  return false;
};

/**
 * @desc    Get all users
 * @route   GET /api/users
 * @access  Private
 */
const getUsers = async (req, res) => {
  try {
    const { department, status, role, search } = req.query;

    // Build query
    let query = {};

    const requester = req.user;
    const adminUser = isAdmin(requester);
    const hodUser = isHod(requester);
    const requesterDepartmentId = getUserDepartmentId(requester);

    let effectiveDepartment = department;
    let allowedHodDepartments = [];

    if (hodUser) {
      allowedHodDepartments = await getAllowedDepartmentIdsForHod(requester);
    }

    if (!adminUser) {
      if (hodUser) {
        if (effectiveDepartment) {
          const deptIdString = effectiveDepartment.toString();
          if (!allowedHodDepartments.includes(deptIdString)) {
            return res.status(403).json({
              success: false,
              message: 'You are not authorized to view this department',
            });
          }
          query.departmentId = deptIdString;
        } else if (allowedHodDepartments.length > 0) {
          query.departmentId = { $in: allowedHodDepartments };
        } else if (requesterDepartmentId) {
          query.departmentId = requesterDepartmentId;
        } else {
          query._id = requester._id;
        }
      } else {
        query._id = requester._id;
        effectiveDepartment = null;
      }
    } else if (effectiveDepartment) {
      query.departmentId = effectiveDepartment;
    }

    if (status) {
      query.status = status;
    }

    if (role) {
      let roleFilterId = null;
      if (mongoose.Types.ObjectId.isValid(role)) {
        roleFilterId = role;
      } else {
        const roleDoc = await Role.findOne({ name: role });
        if (roleDoc) {
          roleFilterId = roleDoc._id;
        } else {
          return res.json({
            success: true,
            count: 0,
            users: [],
          });
        }
      }
      query.roleId = roleFilterId;
    }

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { employeeCode: { $regex: search, $options: 'i' } }
      ];
    }

    let scopeFilter = {};
    try {
      scopeFilter = buildScopeQuery(req.user);
    } catch (scopeError) {
      if (scopeError.statusCode) {
        return res.status(scopeError.statusCode).json({
          success: false,
          message: scopeError.message
        });
      }
      throw scopeError;
    }

    query = { ...query, ...scopeFilter };

    const users = await User.find(query)
      .select('-passwordHash')
      .populate('roleId', 'name permissions description')
      .populate('departmentId', 'name description code')
      .populate('managerId', 'firstName lastName email designation')
      .sort({ createdAt: -1 })
      .lean();

    const formattedUsers = users.map(user => ({
      _id: user._id,
      employeeCode: user.employeeCode,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: `${user.firstName} ${user.lastName}`,
      email: user.email,
      phone: user.phone,
      designation: user.designation,
      department: user.departmentId?.name || null,
      departmentId: user.departmentId?._id || null,
      manager: user.managerId ? `${user.managerId.firstName} ${user.managerId.lastName}` : null,
      managerId: user.managerId?._id || null,
      role: user.roleId?.name || null,
      roleId: user.roleId?._id || null,
      workType: user.workType,
      status: user.status,
      joinedAt: user.joinedAt,
      createdAt: user.createdAt,
      averageRating: user.performance?.currentRating || 0,
    }));

    res.json({
      success: true,
      count: formattedUsers.length,
      users: formattedUsers
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * @desc    Get basic employee info (names/emails) for a department
 * @route   GET /api/users/department/:departmentId/names
 * @access  Private
 */
const getDepartmentEmployeeNames = async (req, res) => {
  try {
    const { departmentId } = req.params;
    if (!departmentId || !mongoose.Types.ObjectId.isValid(departmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid departmentId is required',
      });
    }

    const requester = req.user;
    const adminUser = isAdmin(requester);
    const hodUser = isHod(requester);
    const requesterDepartmentId = getUserDepartmentId(requester);

    let isAuthorized = false;

    if (adminUser) {
      isAuthorized = true;
    } else if (hodUser) {
      const allowedDepartments = await getAllowedDepartmentIdsForHod(requester);
      isAuthorized = allowedDepartments.includes(departmentId.toString());
    } else if (requesterDepartmentId && requesterDepartmentId.toString() === departmentId) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to access this department',
      });
    }

    const users = await User.find({ departmentId })
      .select('firstName lastName fullName email employeeCode designation status')
      .lean();

    const formatted = users.map((user) => {
      const fallbackName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
      return {
        _id: user._id,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        fullName: user.fullName || fallbackName || user.email || 'Unnamed Employee',
        email: user.email,
        employeeCode: user.employeeCode,
        designation: user.designation,
        status: user.status,
      };
    });

    res.json({
      success: true,
      count: formatted.length,
      users: formatted,
    });
  } catch (error) {
    console.error('Error fetching department employee names:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to fetch employees',
    });
  }
};

/**
 * @desc    Get user by ID
 * @route   GET /api/users/:id
 * @access  Private
 */
const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-passwordHash')
      .populate('roleId', 'name permissions description')
      .populate('departmentId', 'name description code')
      .populate('managerId', 'firstName lastName email designation')
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (!canViewUserRecord(user, req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this user'
      });
    }

    res.json({
      success: true,
      user: {
        _id: user._id,
        employeeCode: user.employeeCode,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName} ${user.lastName}`,
        email: user.email,
        phone: user.phone,
        designation: user.designation,
        department: user.departmentId,
        manager: user.managerId,
        role: user.roleId,
        workType: user.workType,
        status: user.status,
        joinedAt: user.joinedAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      }
    });
  } catch (error) {
    console.error('Get user by ID error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * @desc    Create new user
 * @route   POST /api/users
 * @access  Private/Admin
 */
const createUser = async (req, res) => {
  try {
    logToDebugFile('Received createUser request body:', req.body);
    const {
      firstName,
      lastName,
      email,
      departmentId,
      managerId,
      designation,
      workType,
      phone,
      joinedAt,
      roleId: requestedRoleId,
    } = req.body;

    if (!email || !emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'A valid email address is required',
      });
    }

    if (phone) {
      const digits = extractDigits(phone);
      if (!phoneCharsRegex.test(phone) || digits.length < 2 || digits.length > 15) {
        return res.status(400).json({
          success: false,
          message:
            'Phone number must include country code and contain 2-15 digits',
        });
      }
    }

    const requester = req.user;
    const requesterIsAdmin =
      requester?.roleId?.name === 'Admin' ||
      requester?.roleId?.permissions?.includes('admin');
    const requesterIsHod = requester?.roleId?.name === 'HOD';

    let resolvedDepartmentId = departmentId;
    if (requesterIsHod && !requesterIsAdmin) {
      const hodDepartmentId =
        requester?.departmentId?._id?.toString() ||
        requester?.departmentId?.toString();

      if (!hodDepartmentId) {
        return res.status(403).json({
          success: false,
          message:
            'Your profile is missing department mapping. Please contact administrator.',
        });
      }

      if (
        resolvedDepartmentId &&
        resolvedDepartmentId.toString() !== hodDepartmentId
      ) {
        return res.status(403).json({
          success: false,
          message: 'You can only add employees to your own department.',
        });
      }

      resolvedDepartmentId = hodDepartmentId;
    } else if (!resolvedDepartmentId) {
      return res.status(400).json({
        success: false,
        message: 'Department is required',
      });
    }

    // Check if user exists
    const userExists = await User.findOne({ email: email.toLowerCase() });

    if (userExists) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    // Determine Employee Code
    let employeeCode = req.body.employeeId;

    if (!employeeCode) {
      // Find max numeric employee code from ALL users
      const allUsers = await User.find({}, 'employeeCode').lean();
      let maxId = 0;

      allUsers.forEach(u => {
        if (u.employeeCode) {
          // strict numeric check or extract digits? 
          // User asked for "plain numbers", so we treat them as numbers.
          // If there are legacy "EMP001", we should probably extract 1 from it to be safe 
          // so we don't collide if they switch formats.
          const num = parseInt(u.employeeCode.replace(/\D/g, ''), 10);
          if (!isNaN(num) && num > maxId) {
            maxId = num;
          }
        }
      });

      employeeCode = String(maxId + 1);
    } else {
      // Check if provided code exists
      const codeExists = await User.findOne({ employeeCode: { $regex: new RegExp(`^${employeeCode}$`, 'i') } });
      if (codeExists) {
        return res.status(400).json({
          success: false,
          message: 'Employee ID already exists'
        });
      }
    }

    // Determine role
    let resolvedRoleId = null;

    // 1. Try roleId from request
    if (requestedRoleId) {
      if (!mongoose.Types.ObjectId.isValid(requestedRoleId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid role selected',
        });
      }

      const selectedRole = await Role.findById(requestedRoleId);
      if (!selectedRole) {
        return res.status(404).json({
          success: false,
          message: 'Selected role not found',
        });
      }

      const isAdminRole =
        selectedRole.name === 'Admin' ||
        (Array.isArray(selectedRole.permissions) &&
          selectedRole.permissions.includes('admin'));

      if (!requesterIsAdmin && isAdminRole) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to assign the Admin role.',
        });
      }

      resolvedRoleId = selectedRole._id;
    }
    // 2. Try role name from request (e.g. from dropdown)
    else if (req.body.role) {
      logToDebugFile(`Searching for role by name: ${req.body.role}`);
      const roleDoc = await Role.findOne({ name: { $regex: new RegExp(`^${req.body.role}$`, 'i') } });
      if (roleDoc) {
        logToDebugFile('Found role doc:', roleDoc);
        const isAdminRole =
          roleDoc.name === 'Admin' ||
          (Array.isArray(roleDoc.permissions) &&
            roleDoc.permissions.includes('admin'));

        if (!requesterIsAdmin && isAdminRole) {
          return res.status(403).json({
            success: false,
            message: 'You are not authorized to assign the Admin role.',
          });
        }
        resolvedRoleId = roleDoc._id;
      } else {
        logToDebugFile('Role not found by name');
      }
    }

    // 3. Auto-assign fallback
    if (!resolvedRoleId) {
      logToDebugFile('Auto-assigning role fallback');
      resolvedRoleId = await autoAssignRole(designation);
      if (!resolvedRoleId) {
        return res.status(500).json({
          success: false,
          message:
            'Could not assign role. Please ensure Employee role exists in the system.',
        });
      }
    }

    // Validate manager (HOD only)
    let validatedManagerId = managerId;
    if (managerId) {
      const managerUser = await User.findById(managerId).populate(
        'roleId',
        'name'
      );
      if (!managerUser || managerUser.roleId?.name !== 'HOD') {
        return res.status(400).json({
          success: false,
          message: 'Only HODs can be assigned as managers.',
        });
      }

      if (
        managerUser.departmentId?.toString() !== resolvedDepartmentId &&
        managerUser.departmentId?._id?.toString() !== resolvedDepartmentId
      ) {
        return res.status(400).json({
          success: false,
          message: 'Selected manager does not belong to this department.',
        });
      }

      validatedManagerId = managerUser._id;
    }

    // Create user with auto-generated fields
    const userData = {
      employeeCode,
      firstName,
      lastName,
      email: email.toLowerCase(),
      roleId: resolvedRoleId,
      departmentId: resolvedDepartmentId,
      managerId: validatedManagerId,
      designation,
      workType: workType || 'Full-time',
      phone,
      joinedAt: joinedAt || req.body.dateOfJoining || new Date(),
    };
    logToDebugFile('Creating user with data:', userData);

    const user = await User.create({
      ...userData,
      passwordHash: req.body.password || 'password123',
      status: 'Active'
    });

    const populatedUser = await User.findById(user._id)
      .select('-passwordHash')
      .populate('roleId', 'name description')
      .populate('departmentId', 'name description')
      .populate('managerId', 'firstName lastName')
      .lean();

    res.status(201).json({
      success: true,
      message: 'Employee created successfully',
      user: {
        ...populatedUser,
        fullName: `${populatedUser.firstName} ${populatedUser.lastName}`
      }
    });
  } catch (error) {
    logToDebugFile('Create user error:', {
      message: error.message,
      stack: error.stack,
      code: error.code,
      validation: error.errors
    });
    console.error('Create user error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * @desc    Update user
 * @route   PUT /api/users/:id
 * @access  Private/Admin
 */
const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Don't allow updating password through this route
    delete req.body.passwordHash;
    delete req.body.password;
    delete req.body.employeeCode;

    if (req.body.email) {
      if (!emailRegex.test(req.body.email)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid email address',
        });
      }

      const emailInUse = await User.findOne({
        email: req.body.email.toLowerCase(),
        _id: { $ne: req.params.id },
      });

      if (emailInUse) {
        return res.status(400).json({
          success: false,
          message: 'Another user already uses this email address',
        });
      }

      req.body.email = req.body.email.toLowerCase();
    }

    if (req.body.phone) {
      const digits = extractDigits(req.body.phone);
      if (!phoneCharsRegex.test(req.body.phone) || digits.length < 2 || digits.length > 15) {
        return res.status(400).json({
          success: false,
          message: 'Phone number must include country code and contain 2-15 digits',
        });
      }
    }

    if (req.body.departmentId && !mongoose.Types.ObjectId.isValid(req.body.departmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department selected',
      });
    }

    if (req.body.managerId && !mongoose.Types.ObjectId.isValid(req.body.managerId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid manager selected',
      });
    }

    if (req.body.roleId) {
      if (!mongoose.Types.ObjectId.isValid(req.body.roleId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid role selected',
        });
      }

      const selectedRole = await Role.findById(req.body.roleId);
      if (!selectedRole) {
        return res.status(404).json({
          success: false,
          message: 'Selected role not found',
        });
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: Date.now() },
      { new: true, runValidators: true }
    )
      .select('-passwordHash')
      .populate('roleId', 'name permissions')
      .populate('departmentId', 'name description')
      .populate('managerId', 'firstName lastName')
      .lean();

    res.json({
      success: true,
      message: 'User updated successfully',
      user: updatedUser
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * @desc    Delete user
 * @route   DELETE /api/users/:id
 * @access  Private/Admin
 */
const deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    await user.deleteOne();

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * @desc    Get users by department
 * @route   GET /api/users/department/:departmentId
 * @access  Private
 */
const getUsersByDepartment = async (req, res) => {
  try {
    const requester = req.user;
    const adminUser = isAdmin(requester);
    const hodUser = isHod(requester);
    const requesterDepartmentId = getUserDepartmentId(requester);
    const requestedDepartmentId = req.params.departmentId;

    if (!adminUser) {
      if (hodUser) {
        const allowedDepartments = await getAllowedDepartmentIdsForHod(requester);
        const canView =
          allowedDepartments.includes(requestedDepartmentId) ||
          requesterDepartmentId === requestedDepartmentId;
        if (!canView) {
          return res.status(403).json({
            success: false,
            message: 'You are not authorized to view this department',
          });
        }
      } else if (requesterDepartmentId !== requestedDepartmentId) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to view this department',
        });
      }
    }

    const users = await User.find({ departmentId: requestedDepartmentId })
      .select('-passwordHash')
      .populate('roleId', 'name permissions description')
      .populate('departmentId', 'name description')
      .populate('managerId', 'firstName lastName email designation')
      .sort({ firstName: 1 })
      .lean();

    const formattedUsers = users.map(user => ({
      _id: user._id,
      employeeCode: user.employeeCode,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: `${user.firstName} ${user.lastName}`,
      email: user.email,
      phone: user.phone,
      designation: user.designation,
      department: user.departmentId?.name || null,
      manager: user.managerId ? `${user.managerId.firstName} ${user.managerId.lastName}` : null,
      role: user.roleId?.name || null,
      workType: user.workType,
      status: user.status,
      joinedAt: user.joinedAt,
      averageRating: user.performance?.currentRating || 0,
    }));

    res.json({
      success: true,
      count: formattedUsers.length,
      users: formattedUsers
    });
  } catch (error) {
    console.error('Get users by department error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * @desc    Get user name by email
 * @route   GET /api/users/email/:email
 * @access  Private
 */
const getUserNameByEmail = async (req, res) => {
  try {
    const emailParam = req.params.email?.toLowerCase();
    if (!emailParam) {
      return res.status(400).json({
        success: false,
        message: 'Email is required',
      });
    }

    const user = await User.findOne({ email: emailParam })
      .select('firstName lastName email');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.json({
      success: true,
      user: {
        _id: user._id,
        fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        email: user.email,
      },
    });
  } catch (error) {
    console.error('Get user by email error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc    Get user statistics
 * @route   GET /api/users/stats
 * @access  Private/Admin
 */
const getUserStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ status: 'Active' });
    const inactiveUsers = await User.countDocuments({ status: 'Inactive' });

    const usersByDepartment = await User.aggregate([
      {
        $group: {
          _id: '$departmentId',
          count: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'departments',
          localField: '_id',
          foreignField: '_id',
          as: 'department'
        }
      },
      { $unwind: { path: '$department', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          department: '$department.name',
          count: 1
        }
      }
    ]);

    const usersByRole = await User.aggregate([
      {
        $group: {
          _id: '$roleId',
          count: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'roles',
          localField: '_id',
          foreignField: '_id',
          as: 'role'
        }
      },
      { $unwind: { path: '$role', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          role: '$role.name',
          count: 1
        }
      }
    ]);

    res.json({
      success: true,
      stats: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
        byDepartment: usersByDepartment,
        byRole: usersByRole
      }
    });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

const getUserProfileDetails = async (req, res) => {
  try {
    const identifier = req.params.id || 'me';
    const query = buildUserLookupQuery(identifier, req.user);

    if (!query) {
      return res.status(400).json({
        success: false,
        message: 'User identifier is required',
      });
    }

    const user = await User.findOne(query)
      .select(
        'employeeCode firstName lastName email phone designation personalInfo contactInfo departmentId managerId'
      )
      .populate('departmentId', 'name')
      .populate('managerId', 'firstName lastName email designation')
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const managerName =
      user.personalInfo?.reportingManager ||
      (user.managerId
        ? `${user.managerId.firstName || ''} ${user.managerId.lastName || ''
          }`.trim()
        : null);

    res.json({
      success: true,
      data: {
        employeeCode: user.employeeCode,
        name: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
        email: user.contactInfo?.email || user.email,
        phone: user.contactInfo?.phone || user.phone,
        alternatePhone:
          user.contactInfo?.alternatePhone ||
          user.contactInfo?.alternatePhoneNumber ||
          user.alternatePhone ||
          user.alternatePhoneNumber ||
          '',
        address:
          user.contactInfo?.address ||
          user.address ||
          '',
        gender:
          user.personalInfo?.gender ||
          user.gender ||
          '',
        workLocation:
          user.personalInfo?.workLocation ||
          user.workLocation ||
          '',
        department: user.personalInfo?.department || user.departmentId?.name || '',
        reportingManager: managerName || '',
      },
    });
  } catch (error) {
    console.error('Get user profile details error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  getUsersByDepartment,
  getUserNameByEmail,
  getUserStats,
  getDepartmentEmployeeNames,
  getUserProfileDetails,
};
