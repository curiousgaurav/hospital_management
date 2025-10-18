import jwt from 'jsonwebtoken';
import pool from '../config/database.js';

export const requireAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user details including role
    const user = await pool.query('SELECT * FROM users WHERE id = $1', [decoded.userId]);
    if (!user.rows.length) {
      return res.status(401).json({ error: 'User not found' });
    }

    req.user = {
      userId: decoded.userId,
      email: user.rows[0].email,
      userType: user.rows[0].user_type
    };
    
    next();
  } catch (error) {
    console.error('Auth error:', error);
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Role-based access control
export const requireRole = (role) => {
  return (req, res, next) => {
    if (req.user.userType !== role) {
      return res.status(403).json({ error: `Access denied. ${role} role required.` });
    }
    next();
  };
};
