const KRA = require('../models/KRA');
const Department = require('../models/Department');

const isAdmin = (user) =>
  user?.roleId?.name === 'Admin' ||
  (Array.isArray(user?.roleId?.permissions) &&
    user.roleId.permissions.includes('admin'));

const isHod = (user) => user?.roleId?.name === 'HOD';

const getManagedDepartmentIds = async (user) => {
  if (!user?._id) return [];
  const managed = await Department.find({ hodId: user._id }).distinct('_id');
  const currentDept = user?.departmentId?._id || user?.departmentId;
  if (currentDept) managed.push(currentDept);
  return Array.from(new Set(managed.map((id) => id.toString())));
};

const parseWeightageInput = (value, { label = 'KRA', required = false } = {}) => {
  if (value === undefined || value === null || value === '') {
    if (required) {
      return { error: `${label} weightage is required.` };
    }
    return {};
  }

  const parsed = Number(value);
  if (Number.isNaN(parsed) || parsed <= 0 || parsed > 100) {
    return { error: `${label} weightage must be between 1 and 100.` };
  }

  return { value: parsed };
};

// @desc    Get all KRAs
// @route   GET /api/kras
// @access  Private
const getKRAs = async (req, res) => {
  try {
    const kras = await KRA.find()
      .populate('departmentId', 'name')
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: kras.length,
      kras
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get KRA by ID
// @route   GET /api/kras/:id
// @access  Private
const getKRAById = async (req, res) => {
  try {
    const kra = await KRA.findById(req.params.id)
      .populate('departmentId', 'name')
      .populate('createdBy', 'firstName lastName');

    if (!kra) {
      return res.status(404).json({ message: 'KRA not found' });
    }

    res.json({
      success: true,
      kra
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create new KRA
// @route   POST /api/kras
// @access  Private/Admin
const createKRA = async (req, res) => {
  try {
    const { departmentId, name, weightage } = req.body;

    if (!departmentId) {
      return res.status(400).json({
        success: false,
        message: 'Department is required to create a KRA.',
      });
    }

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'KRA name is required.',
      });
    }

    const weightageCheck = parseWeightageInput(weightage, { label: 'KRA' });
    if (weightageCheck.error) {
      return res.status(400).json({
        success: false,
        message: weightageCheck.error,
      });
    }

    if (!isAdmin(req.user)) {
      if (!isHod(req.user)) {
        return res.status(403).json({
          success: false,
          message: 'Only admins or HODs can create KRAs.',
        });
      }

      const allowedDepartments = await getManagedDepartmentIds(req.user);
      if (!allowedDepartments.includes(departmentId.toString())) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to create KRAs for this department.',
        });
      }
    }

    const kraPayload = {
      name: name.trim(),
      description: req.body.description?.trim() || '',
      departmentId,
      createdBy: req.user._id,
    };
    if (weightageCheck.value !== undefined) {
      kraPayload.weightage = weightageCheck.value;
    }

    const kra = await KRA.create(kraPayload);

    res.status(201).json({
      success: true,
      kra,
    });
  } catch (error) {
    console.error('Create KRA error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update KRA
// @route   PUT /api/kras/:id
// @access  Private/Admin
const updateKRA = async (req, res) => {
  try {
    const kra = await KRA.findById(req.params.id);

    if (!kra) {
      return res.status(404).json({ message: 'KRA not found' });
    }

    if (!isAdmin(req.user)) {
      if (!isHod(req.user)) {
        return res.status(403).json({
          success: false,
          message: 'Only admins or HODs can update KRAs.',
        });
      }

      const allowedDepartments = await getManagedDepartmentIds(req.user);
      const kraDepartmentId = kra.departmentId?.toString();
      if (!kraDepartmentId || !allowedDepartments.includes(kraDepartmentId)) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to update this KRA.',
        });
      }
    }

    const updates = {};

    if (req.body.name !== undefined) {
      if (!req.body.name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'KRA name cannot be empty.',
        });
      }
      updates.name = req.body.name.trim();
    }

    if (req.body.description !== undefined) {
      updates.description = req.body.description?.trim() || '';
    }

    const weightageCheck = parseWeightageInput(req.body.weightage, { label: 'KRA' });
    if (weightageCheck.error) {
      return res.status(400).json({
        success: false,
        message: weightageCheck.error,
      });
    }
    if (weightageCheck.value !== undefined) {
      updates.weightage = weightageCheck.value;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields provided for update.',
      });
    }

    updates.updatedAt = Date.now();

    const updatedKRA = await KRA.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate('departmentId', 'name')
      .populate('createdBy', 'firstName lastName');

    res.json({
      success: true,
      kra: updatedKRA
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete KRA
// @route   DELETE /api/kras/:id
// @access  Private/Admin
const deleteKRA = async (req, res) => {
  try {
    const kra = await KRA.findById(req.params.id);

    if (!kra) {
      return res.status(404).json({ message: 'KRA not found' });
    }

    await kra.deleteOne();

    res.json({
      success: true,
      message: 'KRA removed'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get KRAs by department
// @route   GET /api/kras/department/:departmentId
// @access  Private
const getKRAsByDepartment = async (req, res) => {
  try {
    const kras = await KRA.find({ departmentId: req.params.departmentId })
      .populate('departmentId', 'name')
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: kras.length,
      kras
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getKRAs,
  getKRAById,
  createKRA,
  updateKRA,
  deleteKRA,
  getKRAsByDepartment
};
