import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/database.js';

const generateToken = (userId, userType) => {
  return jwt.sign({ userId, userType }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

export async function register(req, res) {
  try {
    const { email, password, name, phone, userType } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    // Check if user exists
    const existing = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
    if (existing.rows.length) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);
    
    // Create user
    const newUser = await pool.query(
      'INSERT INTO users (email, password, user_type, is_verified) VALUES ($1, $2, $3, $4) RETURNING *',
      [email, hashedPassword, userType || 'patient', true]
    );

    const userId = newUser.rows[0].id;

    // Create patient profile if userType is patient
    if (userType === 'patient' || !userType) {
      const patientId = `PAT${Date.now()}`;
      await pool.query(
        'INSERT INTO patients (user_id, patient_id, name, phone) VALUES ($1, $2, $3, $4)',
        [userId, patientId, name, phone]
      );
    }

    const token = generateToken(userId, userType || 'patient');
    
    res.status(201).json({
      token,
      user: {
        id: userId,
        email,
        userType: userType || 'patient'
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password required' });
    }

    // Get user
    const userQuery = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    
    if (!userQuery.rows.length) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const user = userQuery.rows[0];

    // Check password
    if (!user.password) {
      return res.status(400).json({ message: 'Please use Google sign-in' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Get user profile
    let profile = {};
    if (user.user_type === 'patient') {
      const patientQuery = await pool.query('SELECT * FROM patients WHERE user_id = $1', [user.id]);
      profile = patientQuery.rows[0] || {};
    }

    const token = generateToken(user.id, user.user_type);

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        userType: user.user_type,
        profile
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
}
