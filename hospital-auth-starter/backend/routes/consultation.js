import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import pool from '../config/database.js';

const router = Router();

// Get all consultations for user
router.get('/', requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const userType = req.user.userType;
    const { status, type, limit = 20, offset = 0 } = req.query;

    let query, params = [userId];
    let whereConditions = [];
    let paramIndex = 2;

    if (status) {
      whereConditions.push(`c.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }

    if (type) {
      whereConditions.push(`c.consultation_type = $${paramIndex}`);
      params.push(type);
      paramIndex++;
    }

    const whereClause = whereConditions.length > 0 ? ` AND ${whereConditions.join(' AND ')}` : '';

    if (userType === 'patient') {
      query = `
        SELECT c.*, d.name as doctor_name, d.specialization, d.phone as doctor_phone,
               p.amount as paid_amount, p.status as payment_status_detail
        FROM consultations c
        JOIN patients pat ON c.patient_id = pat.id
        JOIN doctors d ON c.doctor_id = d.id
        LEFT JOIN payments p ON c.id = p.consultation_id
        WHERE pat.user_id = $1${whereClause}
        ORDER BY c.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `;
    } else if (userType === 'doctor') {
      query = `
        SELECT c.*, pat.name as patient_name, pat.phone as patient_phone, pat.date_of_birth,
               p.amount as paid_amount, p.status as payment_status_detail
        FROM consultations c
        JOIN doctors d ON c.doctor_id = d.id
        JOIN patients pat ON c.patient_id = pat.id
        LEFT JOIN payments p ON c.id = p.consultation_id
        WHERE d.user_id = $1${whereClause}
        ORDER BY c.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `;
    } else {
      return res.status(403).json({ message: 'Access denied' });
    }

    const consultations = await pool.query(query, params);
    res.json(consultations.rows);
  } catch (error) {
    console.error('Get consultations error:', error);
    res.status(500).json({ message: 'Failed to fetch consultations' });
  }
});

// Get specific consultation details
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const userType = req.user.userType;

    let query;
    if (userType === 'patient') {
      query = `
        SELECT c.*, d.name as doctor_name, d.specialization, d.phone as doctor_phone,
               p.amount as paid_amount, p.status as payment_status_detail,
               cr.id as chat_room_id, cr.status as chat_status
        FROM consultations c
        JOIN patients pat ON c.patient_id = pat.id
        JOIN doctors d ON c.doctor_id = d.id
        LEFT JOIN payments p ON c.id = p.consultation_id
        LEFT JOIN chat_rooms cr ON c.id = cr.consultation_id
        WHERE c.id = $1 AND pat.user_id = $2
      `;
    } else if (userType === 'doctor') {
      query = `
        SELECT c.*, pat.name as patient_name, pat.phone as patient_phone, 
               pat.date_of_birth, pat.gender, pat.address,
               p.amount as paid_amount, p.status as payment_status_detail,
               cr.id as chat_room_id, cr.status as chat_status
        FROM consultations c
        JOIN doctors d ON c.doctor_id = d.id
        JOIN patients pat ON c.patient_id = pat.id
        LEFT JOIN payments p ON c.id = p.consultation_id
        LEFT JOIN chat_rooms cr ON c.id = cr.consultation_id
        WHERE c.id = $1 AND d.user_id = $2
      `;
    } else {
      return res.status(403).json({ message: 'Access denied' });
    }

    const result = await pool.query(query, [id, userId]);
    
    if (!result.rows.length) {
      return res.status(404).json({ message: 'Consultation not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get consultation details error:', error);
    res.status(500).json({ message: 'Failed to fetch consultation details' });
  }
});

// Update consultation status (for doctors)
router.patch('/:id/status', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    const userId = req.user.userId;

    if (req.user.userType !== 'doctor') {
      return res.status(403).json({ message: 'Only doctors can update consultation status' });
    }

    // Verify doctor owns this consultation
    const consultation = await pool.query(
      'SELECT c.* FROM consultations c JOIN doctors d ON c.doctor_id = d.id WHERE c.id = $1 AND d.user_id = $2',
      [id, userId]
    );

    if (!consultation.rows.length) {
      return res.status(404).json({ message: 'Consultation not found' });
    }

    // Update consultation
    const updates = ['status = $2'];
    const params = [id, status];
    let paramIndex = 3;

    if (notes) {
      updates.push(`notes = $${paramIndex}`);
      params.push(notes);
      paramIndex++;
    }

    if (status === 'completed') {
      updates.push(`ended_at = CURRENT_TIMESTAMP`);
    }

    const query = `UPDATE consultations SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`;
    const result = await pool.query(query, params);

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update consultation status error:', error);
    res.status(500).json({ message: 'Failed to update consultation status' });
  }
});

// Cancel consultation
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user.userId;
    const userType = req.user.userType;

    // Verify user owns this consultation
    let verifyQuery;
    if (userType === 'patient') {
      verifyQuery = 'SELECT c.* FROM consultations c JOIN patients p ON c.patient_id = p.id WHERE c.id = $1 AND p.user_id = $2';
    } else if (userType === 'doctor') {
      verifyQuery = 'SELECT c.* FROM consultations c JOIN doctors d ON c.doctor_id = d.id WHERE c.id = $1 AND d.user_id = $2';
    } else {
      return res.status(403).json({ message: 'Access denied' });
    }

    const consultation = await pool.query(verifyQuery, [id, userId]);

    if (!consultation.rows.length) {
      return res.status(404).json({ message: 'Consultation not found' });
    }

    const consult = consultation.rows[0];

    // Check if consultation can be cancelled
    if (consult.status === 'completed' || consult.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot cancel completed or already cancelled consultation' });
    }

    // Update consultation status
    await pool.query(
      'UPDATE consultations SET status = $1, cancelled_reason = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
      ['cancelled', reason || 'Cancelled by user', id]
    );

    // Close chat room if exists
    await pool.query(
      'UPDATE chat_rooms SET status = $1 WHERE consultation_id = $2',
      ['closed', id]
    );

    res.json({ success: true, message: 'Consultation cancelled successfully' });
  } catch (error) {
    console.error('Cancel consultation error:', error);
    res.status(500).json({ message: 'Failed to cancel consultation' });
  }
});

// Get consultation statistics (for doctors/management)
router.get('/stats/summary', requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const userType = req.user.userType;

    if (userType === 'doctor') {
      const stats = await pool.query(`
        SELECT 
          COUNT(*) as total_consultations,
          COUNT(*) FILTER (WHERE status = 'completed') as completed_consultations,
          COUNT(*) FILTER (WHERE status = 'scheduled') as scheduled_consultations,
          COUNT(*) FILTER (WHERE status = 'active') as active_consultations,
          COUNT(*) FILTER (WHERE consultation_type = 'video') as video_calls,
          COUNT(*) FILTER (WHERE consultation_type = 'audio') as audio_calls,
          COUNT(*) FILTER (WHERE consultation_type = 'chat') as chat_sessions,
          COALESCE(SUM(amount) FILTER (WHERE payment_status = 'paid'), 0) as total_earnings
        FROM consultations c
        JOIN doctors d ON c.doctor_id = d.id
        WHERE d.user_id = $1 AND c.created_at >= CURRENT_DATE - INTERVAL '30 days'
      `, [userId]);

      res.json(stats.rows[0]);
    } else if (userType === 'patient') {
      const stats = await pool.query(`
        SELECT 
          COUNT(*) as total_consultations,
          COUNT(*) FILTER (WHERE status = 'completed') as completed_consultations,
          COUNT(*) FILTER (WHERE status = 'scheduled') as upcoming_consultations,
          COUNT(*) FILTER (WHERE consultation_type = 'video') as video_calls,
          COUNT(*) FILTER (WHERE consultation_type = 'audio') as audio_calls,
          COUNT(*) FILTER (WHERE consultation_type = 'chat') as chat_sessions,
          COALESCE(SUM(amount) FILTER (WHERE payment_status = 'paid'), 0) as total_spent
        FROM consultations c
        JOIN patients p ON c.patient_id = p.id
        WHERE p.user_id = $1 AND c.created_at >= CURRENT_DATE - INTERVAL '30 days'
      `, [userId]);

      res.json(stats.rows[0]);
    } else {
      res.status(403).json({ message: 'Access denied' });
    }
  } catch (error) {
    console.error('Get consultation stats error:', error);
    res.status(500).json({ message: 'Failed to fetch consultation statistics' });
  }
});

export default router;
