const KRAssignment = require('../models/KRAssignment');
const KPI = require('../models/KPI');

const buildKpiTargetMap = (kpiPayload = []) => {
  if (!Array.isArray(kpiPayload)) return new Map();
  return kpiPayload
    .filter((item) => item && item.kpiId)
    .reduce((map, item) => {
      map.set(item.kpiId.toString(), {
        kpiId: item.kpiId,
        weightage: item.weightage,
        targetValue: item.targetValue,
        targetUnit: item.targetUnit,
        targetNotes: item.targetNotes,
      });
      return map;
    }, new Map());
};

// @desc    Create assignment of KRA with multiple KPIs to an employee
// @route   POST /api/assignments
// @access  Private (HOD/Manager/Admin)
const createAssignment = async (req, res) => {
  try {
    const { departmentId, kraId, employeeId, kpis, kraWeightage, dueDate } = req.body;

    if (
      !departmentId ||
      !kraId ||
      !employeeId ||
      kraWeightage === undefined
    ) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    if (!dueDate) {
      return res.status(400).json({ success: false, message: 'Due date is required' });
    }

    const kraWeightValue = Number(kraWeightage);
    if (Number.isNaN(kraWeightValue) || kraWeightValue <= 0 || kraWeightValue > 100) {
      return res
        .status(400)
        .json({ success: false, message: 'KRA weightage must be between 1 and 100' });
    }

    const kraKpis = await KPI.find({ kraId }).select('_id weightage name');

    if (!kraKpis.length) {
      return res.status(400).json({
        success: false,
        message: 'No KPIs are mapped to this KRA. Add KPIs before assigning it.',
      });
    }

    const kpiInputMap = buildKpiTargetMap(kpis);
    const normalizedKpis = [];
    for (const kpiDoc of kraKpis) {
      const mapKey = kpiDoc._id.toString();
      const incoming = kpiInputMap.get(mapKey);
      if (!incoming || !incoming.targetValue || !incoming.targetValue.toString().trim()) {
        return res.status(400).json({
          success: false,
          message: `Provide target values for KPI "${kpiDoc.name}" before assigning.`,
        });
      }

      const parsedWeight =
        incoming.weightage !== undefined && incoming.weightage !== null
          ? Number(incoming.weightage)
          : Number(kpiDoc.weightage || 0);

      if (Number.isNaN(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
        return res.status(400).json({
          success: false,
          message: `Invalid weightage for KPI "${kpiDoc.name}".`,
        });
      }

      normalizedKpis.push({
        kpiId: kpiDoc._id,
        weightage: parsedWeight,
        targetValue: incoming.targetValue.toString().trim(),
        targetUnit: incoming.targetUnit ? incoming.targetUnit.toString().trim() : '',
        targetNotes: incoming.targetNotes ? incoming.targetNotes.toString().trim() : '',
      });
    }

    const totalWeight = normalizedKpis.reduce((sum, { weightage }) => sum + Number(weightage || 0), 0);
    if (totalWeight > 100 + 0.0001) {
      return res.status(400).json({
        success: false,
        message: 'Total KPI weightage must not exceed 100%',
      });
    }

    const parsedDueDate = new Date(dueDate);
    if (
      (typeof dueDate === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) ||
      Number.isNaN(parsedDueDate.getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: 'Due date must be a valid date (YYYY-MM-DD)',
      });
    }

    const existingAssignments = await KRAssignment.find({ employeeId });
    const existingTotal = existingAssignments.reduce(
      (sum, assignment) => sum + Number(assignment.kraWeightage || 0),
      0
    );

    if (existingTotal + kraWeightValue > 100) {
      return res.status(400).json({
        success: false,
        message: 'This employee already has KRAs totaling 100%. Reduce existing load before assigning more.',
      });
    }

    const assignment = await KRAssignment.create({
      departmentId,
      kraId,
      kraWeightage: kraWeightValue,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      employeeId,
      kpis: normalizedKpis,
      assignedBy: req.user._id,
    });

    const populated = await KRAssignment.findById(assignment._id)
      .populate('departmentId', 'name')
      .populate('kraId', 'name description')
      .populate('employeeId', 'firstName lastName email')
      .populate('kpis.kpiId', 'name description');

    res.status(201).json({ success: true, assignment: populated });
  } catch (error) {
    console.error('Create assignment error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    List assignments by department
// @route   GET /api/assignments/department/:departmentId
// @access  Private
const listByDepartment = async (req, res) => {
  try {
    const { departmentId } = req.params;
    const assignments = await KRAssignment.find({ departmentId })
      .populate('departmentId', 'name')
      .populate('kraId', 'name description')
      .populate('employeeId', 'firstName lastName email')
      .populate('kpis.kpiId', 'name description');

    res.json({ success: true, count: assignments.length, assignments });
  } catch (error) {
    console.error('List assignments error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    List assignments for the authenticated employee
// @route   GET /api/assignments/mine
// @access  Private
const listForCurrentEmployee = async (req, res) => {
  try {
    const employeeId = req.user?._id;
    if (!employeeId) {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    const assignments = await KRAssignment.find({ employeeId })
      .populate('departmentId', 'name')
      .populate('kraId', 'name title description status priority startDate endDate')
      .populate('employeeId', 'firstName lastName email')
      .populate('kpis.kpiId', 'name title description target unit');

    res.json({ success: true, count: assignments.length, assignments });
  } catch (error) {
    console.error('List employee assignments error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update an assignment's KPIs, weight, or due date
// @route   PUT /api/assignments/:assignmentId
// @access  Private (HOD/Manager/Admin)
const updateAssignment = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const { kpis, kraWeightage, dueDate } = req.body;

    const assignment = await KRAssignment.findById(assignmentId);
    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    if (kraWeightage !== undefined) {
      const kraWeightValue = Number(kraWeightage);
      if (Number.isNaN(kraWeightValue) || kraWeightValue <= 0 || kraWeightValue > 100) {
        return res
          .status(400)
          .json({ success: false, message: 'KRA weightage must be between 1 and 100' });
      }
      const otherAssignments = await KRAssignment.find({
        employeeId: assignment.employeeId,
        _id: { $ne: assignmentId },
      });
      const otherTotal = otherAssignments.reduce(
        (sum, item) => sum + Number(item.kraWeightage || 0),
        0
      );
      if (otherTotal + kraWeightValue > 100) {
        return res.status(400).json({
          success: false,
          message: 'Total KRA weightage for this employee cannot exceed 100%.',
        });
      }
      assignment.kraWeightage = kraWeightValue;
    }

    if (dueDate !== undefined) {
      assignment.dueDate = dueDate ? new Date(dueDate) : null;
    }

    if (kpis !== undefined) {
      if (!Array.isArray(kpis) || kpis.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Provide at least one KPI with target details.',
        });
      }
      const totalWeight = kpis.reduce((sum, k) => sum + Number(k.weightage || 0), 0);
      if (totalWeight > 100) {
        return res.status(400).json({
          success: false,
          message: 'Total KPI weightage must not exceed 100%',
        });
      }

      const normalizedKpis = [];
      for (const kpiItem of kpis) {
        if (!kpiItem?.kpiId) {
          return res.status(400).json({
            success: false,
            message: 'Each KPI entry must include a KPI identifier.',
          });
        }
        if (!kpiItem.targetValue || !kpiItem.targetValue.toString().trim()) {
          return res.status(400).json({
            success: false,
            message: 'Each KPI entry must include a target value.',
          });
        }
        normalizedKpis.push({
          kpiId: kpiItem.kpiId,
          weightage: Number(kpiItem.weightage || 0),
          targetValue: kpiItem.targetValue.toString().trim(),
          targetUnit: kpiItem.targetUnit ? kpiItem.targetUnit.toString().trim() : '',
          targetNotes: kpiItem.targetNotes ? kpiItem.targetNotes.toString().trim() : '',
        });
      }
      assignment.kpis = normalizedKpis;
    }

    await assignment.save();

    const populated = await KRAssignment.findById(assignmentId)
      .populate('departmentId', 'name')
      .populate('kraId', 'name title description status priority startDate endDate')
      .populate('employeeId', 'firstName lastName email')
      .populate('kpis.kpiId', 'name title description target unit status');

    res.json({ success: true, assignment: populated });
  } catch (error) {
    console.error('Update assignment error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete an assignment
// @route   DELETE /api/assignments/:assignmentId
// @access  Private (HOD/Manager/Admin)
const deleteAssignment = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const assignment = await KRAssignment.findById(assignmentId);

    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    await assignment.deleteOne();

    res.json({ success: true, message: 'Assignment deleted' });
  } catch (error) {
    console.error('Delete assignment error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createAssignment,
  listByDepartment,
  listForCurrentEmployee,
  updateAssignment,
  deleteAssignment,
};

