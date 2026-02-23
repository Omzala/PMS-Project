const KPI = require('../models/KPI');
const KRA = require('../models/KRA');
const Department = require('../models/Department');
const Task = require('../models/Task');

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

const buildKpiListQuery = (filter) =>
  KPI.find(filter)
    .populate('kraId', 'title name weight')
    .populate('assignedTo', 'firstName lastName email designation')
    .populate('assignedBy', 'firstName lastName')
    .sort({ createdAt: -1 });

const parseWeightageInput = (value, { label = 'KPI', required = false } = {}) => {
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

// @desc    Get all KPIs
// @route   GET /api/kpis
// @access  Private
const parseBooleanQuery = (value) => {
  if (typeof value === 'string') {
    return ['true', '1', 'yes'].includes(value.toLowerCase());
  }
  return Boolean(value);
};

const getKPIs = async (req, res) => {
  try {
    const { userId, kraId, kraIds, includeTaskStats, includeTaskCount } = req.query;
    const baseFilter = {};

    // Filter by assigned user if specified
    if (userId) {
      baseFilter.assignedTo = userId;
    }

    const kraFilterIds = [];
    if (kraIds) {
      kraIds
        .split(',')
        .map((id) => id && id.trim())
        .filter(Boolean)
        .forEach((id) => kraFilterIds.push(id));
    }

    const primaryFilter = { ...baseFilter };
    if (kraFilterIds.length === 1) {
      primaryFilter.kraId = kraFilterIds[0];
    } else if (kraFilterIds.length > 1) {
      primaryFilter.kraId = { $in: kraFilterIds };
    } else if (kraId) {
      primaryFilter.kraId = kraId;
    }

    let kpis = await buildKpiListQuery(primaryFilter);

    // If nothing was found and a kraId was provided, retry with a fallback that compares
    // the stringified kraId. This covers legacy data where kraId may have been stored
    // as a string instead of an ObjectId.
    if (!kraFilterIds.length && kraId && (!kpis || kpis.length === 0)) {
      const kraIdString = kraId.toString();
      const fallbackFilter = {
        ...baseFilter,
        $expr: { $eq: [{ $toString: '$kraId' }, kraIdString] },
      };
      kpis = await buildKpiListQuery(fallbackFilter);
    }

    const shouldIncludeTaskStats = parseBooleanQuery(includeTaskStats) || parseBooleanQuery(includeTaskCount);
    let taskCounts = {};

    if (shouldIncludeTaskStats && kpis.length) {
      const kpiIds = kpis
        .map((kpi) => {
          if (!kpi?._id) return null;
          return kpi._id;
        })
        .filter(Boolean);

      if (kpiIds.length) {
        const aggregatedCounts = await Task.aggregate([
          {
            $match: { kpiId: { $in: kpiIds } },
          },
          {
            $group: { _id: '$kpiId', count: { $sum: 1 } },
          },
        ]);

        taskCounts = aggregatedCounts.reduce((map, entry) => {
          map[entry._id.toString()] = entry.count;
          return map;
        }, {});
      }
    }

    const payloadKpis = shouldIncludeTaskStats
      ? kpis.map((kpi) => {
          const plain = kpi.toObject ? kpi.toObject() : kpi;
          const key = plain?._id ? plain._id.toString() : '';
          return {
            ...plain,
            taskCount: key ? taskCounts[key] || 0 : 0,
          };
        })
      : kpis;

    res.json({
      success: true,
      count: payloadKpis.length,
      kpis: payloadKpis,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get KPI by ID
// @route   GET /api/kpis/:id
// @access  Private
const getKPIById = async (req, res) => {
  try {
    const kpi = await KPI.findById(req.params.id)
      .populate('kraId', 'title weight')
      .populate('assignedTo', 'firstName lastName email designation')
      .populate('assignedBy', 'firstName lastName');

    if (!kpi) {
      return res.status(404).json({ message: 'KPI not found' });
    }

    res.json({
      success: true,
      kpi
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create new KPI
// @route   POST /api/kpis
// @access  Private/Admin
const createKPI = async (req, res) => {
  try {
    const { kraId, name, weightage } = req.body;

    if (!kraId) {
      return res.status(400).json({
        success: false,
        message: 'KRA is required for KPI creation.',
      });
    }

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'KPI name is required.',
      });
    }

    const weightageCheck = parseWeightageInput(weightage, { label: 'KPI', required: true });
    if (weightageCheck.error) {
      return res.status(400).json({
        success: false,
        message: weightageCheck.error,
      });
    }

    const kra = await KRA.findById(kraId);
    if (!kra) {
      return res.status(404).json({
        success: false,
        message: 'Parent KRA not found.',
      });
    }

    if (!isAdmin(req.user)) {
      if (!isHod(req.user)) {
        return res.status(403).json({
          success: false,
          message: 'Only admins or HODs can create KPIs.',
        });
      }

      const allowedDepartments = await getManagedDepartmentIds(req.user);
      const kraDepartmentId = kra.departmentId?.toString();
      if (!kraDepartmentId || !allowedDepartments.includes(kraDepartmentId)) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to create KPIs for this KRA.',
        });
      }
    }

    const kpi = await KPI.create({
      kraId,
      name: name.trim(),
      description: req.body.description?.trim() || '',
      weightage: weightageCheck.value,
      assignedTo: req.body.assignedTo,
      assignedBy: req.user._id,
      status: req.body.status,
      progress: req.body.progress,
      currentValue: req.body.currentValue,
    });

    const populatedKPI = await KPI.findById(kpi._id)
      .populate('kraId', 'title weight name departmentId')
      .populate('assignedTo', 'firstName lastName email designation')
      .populate('assignedBy', 'firstName lastName');

    res.status(201).json({
      success: true,
      kpi: populatedKPI,
    });
  } catch (error) {
    console.error('Create KPI error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update KPI
// @route   PUT /api/kpis/:id
// @access  Private
const updateKPI = async (req, res) => {
  try {
    const kpi = await KPI.findById(req.params.id).populate('kraId', 'departmentId title name');

    if (!kpi) {
      return res.status(404).json({ message: 'KPI not found' });
    }

    if (!isAdmin(req.user)) {
      if (!isHod(req.user)) {
        return res.status(403).json({
          success: false,
          message: 'Only admins or HODs can update KPIs.',
        });
      }

      const allowedDepartments = await getManagedDepartmentIds(req.user);
      const kraDepartmentId =
        kpi.kraId?.departmentId?._id?.toString() || kpi.kraId?.departmentId?.toString();
      if (!kraDepartmentId || !allowedDepartments.includes(kraDepartmentId)) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to update this KPI.',
        });
      }
    }

    const updates = {};

    if (req.body.name !== undefined) {
      if (!req.body.name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'KPI name cannot be empty.',
        });
      }
      updates.name = req.body.name.trim();
    }

    if (req.body.description !== undefined) {
      updates.description = req.body.description?.trim() || '';
    }

    const weightageCheck = parseWeightageInput(req.body.weightage, { label: 'KPI' });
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

    const updatedKPI = await KPI.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate('kraId', 'title weight')
      .populate('assignedTo', 'firstName lastName email designation')
      .populate('assignedBy', 'firstName lastName');

    res.json({
      success: true,
      kpi: updatedKPI,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete KPI
// @route   DELETE /api/kpis/:id
// @access  Private/Admin
const deleteKPI = async (req, res) => {
  try {
    const kpi = await KPI.findById(req.params.id);

    if (!kpi) {
      return res.status(404).json({ message: 'KPI not found' });
    }

    await kpi.deleteOne();

    res.json({
      success: true,
      message: 'KPI removed'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get KPIs by user
// @route   GET /api/kpis/user/:userId
// @access  Private
const getKPIsByUser = async (req, res) => {
  try {
    const kpis = await KPI.find({ assignedTo: req.params.userId })
      .populate('kraId', 'title weight')
      .populate('assignedTo', 'firstName lastName email designation')
      .populate('assignedBy', 'firstName lastName')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: kpis.length,
      kpis
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update KPI progress
// @route   PATCH /api/kpis/:id/progress
// @access  Private
const updateKPIProgress = async (req, res) => {
  try {
    const { currentValue, progress } = req.body;

    const kpi = await KPI.findById(req.params.id);

    if (!kpi) {
      return res.status(404).json({ message: 'KPI not found' });
    }

    kpi.currentValue = currentValue !== undefined ? currentValue : kpi.currentValue;
    kpi.progress = progress !== undefined ? progress : kpi.progress;
    kpi.updatedAt = Date.now();

    // Auto-update status based on progress
    if (kpi.progress === 100) {
      kpi.status = 'Completed';
    } else if (kpi.progress > 0) {
      kpi.status = 'In Progress';
    }

    await kpi.save();

    const updatedKPI = await KPI.findById(kpi._id)
      .populate('kraId', 'title weight')
      .populate('assignedTo', 'firstName lastName email designation')
      .populate('assignedBy', 'firstName lastName');

    res.json({
      success: true,
      kpi: updatedKPI
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getKPIs,
  getKPIById,
  createKPI,
  updateKPI,
  deleteKPI,
  getKPIsByUser,
  updateKPIProgress
};
