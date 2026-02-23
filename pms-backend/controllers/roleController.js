// backend/controllers/roleController.js
const Role = require('../models/Role');

/**
 * @desc    Get all roles
 * @route   GET /api/roles
 * @access  Private
 */
const getRoles = async (req, res) => {
  try {
    const roles = await Role.find().sort({ level: -1, name: 1 }).lean();

    res.json({
      success: true,
      count: roles.length,
      roles
    });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
};

/**
 * @desc    Get role by ID
 * @route   GET /api/roles/:id
 * @access  Private
 */
const getRoleById = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id).lean();

    if (!role) {
      return res.status(404).json({ 
        success: false,
        message: 'Role not found' 
      });
    }

    res.json({
      success: true,
      role
    });
  } catch (error) {
    console.error('Get role by ID error:', error);
    res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
};

module.exports = {
  getRoles,
  getRoleById
};