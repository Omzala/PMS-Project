// backend/utils/generateToken.js
const jwt = require('jsonwebtoken');

const generateToken = (payload) => {
  // Keep secret in env var: process.env.JWT_SECRET
  const secret = process.env.JWT_SECRET || 'dev_jwt_secret_change_me';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

  return jwt.sign(payload, secret, { expiresIn });
};

module.exports = generateToken;
