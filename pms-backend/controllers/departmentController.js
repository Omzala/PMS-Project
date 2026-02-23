const Department = require('../models/Department');
const User = require('../models/User');
const getNextSequence = require('../utils/getNextSequence');

const sanitizeCode = (code = '') =>
  code
    .toString()
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();

const generateDepartmentCode = async () => {
  const prefix = 'DEP';
  const randomCode = async () => {
    const randomNumber = Math.floor(Math.random() * 900000) + 100000; // 6 digits
    const code = `${prefix}${randomNumber}`;
    const exists = await Department.exists({ code });
    return { code, exists };
  };

  for (let attempt = 0; attempt < 25; attempt++) {
    const { code, exists } = await randomCode();
    if (!exists) {
      return code;
    }
  }

  // Fallback to timestamp-based code if random attempts failed
  return `${prefix}${Date.now()}`;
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

// @desc    Get all departments
// @route   GET /api/departments
// @access  Private
const getDepartments = async (req, res) => {
  try {
    const query = {};
    if (!isAdmin(req.user)) {
      if (isHod(req.user)) {
        query.hodId = req.user._id;
      } else {
        const userDeptId = getUserDepartmentId(req.user);
        if (userDeptId) {
          query._id = userDeptId;
        } else {
          return res.json({
            success: true,
            count: 0,
            departments: [],
          });
        }
      }
    }

    const departments = await Department.find(query)
      .populate('hodId', 'firstName lastName email designation')
      .sort({ createdAt: -1 })
      .lean();

    const departmentIds = departments.map(d => d._id);

    // Calcluate employee counts via aggregation
    const employeeCounts = await User.aggregate([
      { $match: { departmentId: { $in: departmentIds } } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } }
    ]);

    const countMap = {};
    employeeCounts.forEach(item => {
      countMap[item._id.toString()] = item.count;
    });

    const departmentsWithCount = departments.map((dept) => {
      const employeeCount = countMap[dept._id.toString()] || 0;

      return {
        _id: dept._id,
        departmentNumber: dept.departmentNumber,
        name: dept.name,
        code: dept.code,
        description: dept.description,
        hod: dept.hodId ? `${dept.hodId.firstName} ${dept.hodId.lastName}` : null,
        hodId: dept.hodId ? dept.hodId._id : null,
        hodEmail: dept.hodId ? dept.hodId.email : null,
        employeeCount,
        status: dept.status,
        createdAt: dept.createdAt,
        updatedAt: dept.updatedAt
      };
    });

    res.json({
      success: true,
      count: departmentsWithCount.length,
      departments: departmentsWithCount
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get department by ID
// @route   GET /api/departments/:id
// @access  Private
const getDepartmentById = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id)
      .populate('hodId', 'firstName lastName email designation')
      .lean();

    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found',
      });
    }

    if (!isAdmin(req.user)) {
      const userDeptId = getUserDepartmentId(req.user);
      const managesDept =
        isHod(req.user) &&
        department.hodId &&
        department.hodId._id?.toString() === req.user._id.toString();

      const belongsToDept =
        userDeptId && department._id.toString() === userDeptId;

      if (!managesDept && !belongsToDept) {
        return res.status(403).json({
          success: false,
          message: 'You do not have access to this department',
        });
      }
    }

    const employeeCount = await User.countDocuments({
      departmentId: department._id,
    });

    res.json({
      success: true,
      department: {
        _id: department._id,
        name: department.name,
        departmentNumber: department.departmentNumber,
        code: department.code,
        description: department.description,
        hod: department.hodId
          ? `${department.hodId.firstName} ${department.hodId.lastName}`
          : null,
        hodId: department.hodId ? department.hodId._id : null,
        hodEmail: department.hodId ? department.hodId.email : null,
        employeeCount,
        status: department.status,
        createdAt: department.createdAt,
        updatedAt: department.updatedAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Create new department
// @route   POST /api/departments
// @access  Private/Admin
const createDepartment = async (req, res) => {
  try {
    const { code, ...rest } = req.body;
    const requesterIsAdmin = isAdmin(req.user);
    const requesterIsHod = isHod(req.user);

    if (!requesterIsAdmin && !requesterIsHod) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to create departments',
      });
    }

    let departmentCode = code ? sanitizeCode(code) : null;

    if (departmentCode) {
      const duplicate = await Department.findOne({ code: departmentCode });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Department code "${departmentCode}" is already in use`,
        });
      }
    } else {
      departmentCode = await generateDepartmentCode();
    }

    const departmentNumber = await getNextSequence('department');

    const payload = {
      ...rest,
      code: departmentCode,
      departmentNumber,
    };

    if (!requesterIsAdmin) {
      // HODs can only create departments they manage
      payload.hodId = req.user._id;
    }

    if (payload.hodId) {
      try {
        await ensureHodUser(payload.hodId);
      } catch (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError.message,
        });
      }
    }

    const department = await Department.create(payload);

    await syncHodDepartmentMapping(department._id, payload.hodId, null);

    const populatedDepartment = await Department.findById(department._id)
      .populate('hodId', 'firstName lastName email designation')
      .lean();

    res.status(201).json({
      success: true,
      message: 'Department created successfully',
      department: populatedDepartment
    });
  } catch (error) {
    console.error('Create department error:', error);

    if (error.code === 11000 && error.keyPattern?.code) {
      return res.status(400).json({
        success: false,
        message: `Department code "${req.body.code}" already exists. Please use a different code.`,
      });
    }

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update department
// @route   PUT /api/departments/:id
// @access  Private/Admin
const updateDepartment = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);

    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found',
      });
    }

    const requestPayload = { ...req.body };

    if (!isAdmin(req.user)) {
      const managesDept =
        department.hodId &&
        department.hodId.toString() === req.user._id.toString();

      if (!managesDept) {
        return res.status(403).json({
          success: false,
          message: 'You can only update departments you manage',
        });
      }

      requestPayload.hodId = req.user._id;
    }

    if (requestPayload.code) {
      requestPayload.code = sanitizeCode(requestPayload.code);
      const duplicate = await Department.findOne({
        code: requestPayload.code,
        _id: { $ne: req.params.id },
      });

      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Department code "${requestPayload.code}" is already in use`,
        });
      }
    }

    if (requestPayload.hodId) {
      try {
        await ensureHodUser(requestPayload.hodId);
      } catch (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError.message,
        });
      }
    }

    delete requestPayload.departmentNumber;

    const updatedDepartment = await Department.findByIdAndUpdate(
      req.params.id,
      { ...requestPayload, updatedAt: Date.now() },
      { new: true, runValidators: true }
    )
      .populate('hodId', 'firstName lastName email designation')
      .lean();

    await syncHodDepartmentMapping(
      req.params.id,
      requestPayload.hodId,
      department.hodId
    );

    res.json({
      success: true,
      message: 'Department updated successfully',
      department: updatedDepartment,
    });
  } catch (error) {
    console.error('Update department error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete department
// @route   DELETE /api/departments/:id
// @access  Private/Admin
const deleteDepartment = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);

    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found'
      });
    }

    // Check if department has employees
    const employeeCount = await User.countDocuments({ departmentId: department._id });

    if (employeeCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete department with ${employeeCount} employees. Please reassign employees first.`
      });
    }

    await department.deleteOne();

    res.json({
      success: true,
      message: 'Department deleted successfully'
    });
  } catch (error) {
    console.error('Delete department error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Helper functions
const ensureHodUser = async (hodId) => {
  if (!hodId) return null;

  const hodUser = await User.findById(hodId)
    .populate('roleId', 'name')
    .lean();

  if (!hodUser) {
    throw new Error('Selected HOD user was not found');
  }

  if (hodUser.roleId?.name !== 'HOD') {
    throw new Error('Selected user is not assigned the HOD role');
  }

  return hodUser;
};

const syncHodDepartmentMapping = async (departmentId, newHodId, previousHodId) => {
  if (previousHodId && (!newHodId || previousHodId.toString() !== newHodId.toString())) {
    await User.updateOne(
      { _id: previousHodId, departmentId: departmentId },
      { $unset: { departmentId: '' } }
    );
  }

  if (newHodId) {
    await User.updateOne(
      { _id: newHodId },
      { $set: { departmentId: departmentId } }
    );
  }
};

module.exports = {
  getDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment
};
