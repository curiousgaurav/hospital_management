import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/database.js';

const router = Router();

// Login for all user types
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const user = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    
    if (!user.rows.length) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const userData = user.rows[0];
    const isValidPassword = await bcrypt.compare(password, userData.password);
    
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: userData.id, email: userData.email },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      token,
      user: {
        id: userData.id,
        email: userData.email,
        userType: userData.user_type
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Patient registration only (others are pre-created)
router.post('/register-patient', async (req, res) => {
  try {
    const { email, password, name, phone, address } = req.body;

    // Check if user already exists
    const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await pool.query(
      'INSERT INTO users (email, password, user_type, is_verified) VALUES ($1, $2, $3, $4) RETURNING *',
      [email, hashedPassword, 'patient', true]
    );

    // Create patient profile
    await pool.query(
      'INSERT INTO patients (user_id, name, phone, address) VALUES ($1, $2, $3, $4)',
      [user.rows[0].id, name, phone, address || '']
    );

    res.json({
      success: true,
      message: 'Patient registered successfully',
      userId: user.rows[0].id
    });

  } catch (error) {
    console.error('Patient registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

export default router;
