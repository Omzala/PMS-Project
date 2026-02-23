const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization?.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token provided'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Simplified user query - only get roleId
    req.user = await User.findById(decoded.id)
      .select('-passwordHash')
      .populate('roleId', 'name permissions')
      .lean();

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }

    if (req.user.status !== 'Active') {
      return res.status(403).json({
        success: false,
        message: 'Account not active'
      });
    }

    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized'
    });
  }
};

const isAdminUser = (user) => {
  if (!user?.roleId) return false;
  return (
    user.roleId.name === 'Admin' ||
    (Array.isArray(user.roleId.permissions) && user.roleId.permissions.includes('admin'))
  );
};

const isHodUser = (user) => user?.roleId?.name === 'HOD';

const admin = (req, res, next) => {
  if (isAdminUser(req.user)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Not authorized as admin',
  });
};

const adminOrHod = (req, res, next) => {
  if (isAdminUser(req.user) || isHodUser(req.user)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Not authorized for this action',
  });
};

const manager = (req, res, next) => {
  if (req.user?.roleId) {
    const isManager =
      req.user.roleId.name === 'HOD' ||
      req.user.roleId.name === 'Team Leader' ||
      req.user.roleId.name === 'Associate HOD' ||
      isAdminUser(req.user) ||
      (Array.isArray(req.user.roleId.permissions) && req.user.roleId.permissions.includes('approve'));

    if (isManager) {
      return next();
    }
  }
  return res.status(403).json({
    success: false,
    message: 'Not authorized as manager',
  });
};

const checkPermission = (permission) => {
  return (req, res, next) => {
    if (req.user?.roleId?.permissions?.includes(permission)) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: `Not authorized - ${permission} permission required`
    });
  };
};

module.exports = {
  protect,
  admin,
  adminOrHod,
  manager,
  checkPermission,
};
