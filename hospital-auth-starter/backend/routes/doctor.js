import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import pool from '../config/database.js';

const router = Router();

// Existing dashboard stats code...
router.get('/dashboard-stats', requireAuth, requireRole('doctor'), async (req, res) => {
  // ... existing code from previous response
});

// Chat & Video Features
// Get active chat rooms for doctor
router.get('/chat-rooms', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const userId = req.user.userId;
    const doctorQuery = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
    const doctorId = doctorQuery.rows[0].id;

    const chatRooms = await pool.query(
      `SELECT cr.*, p.name as patient_name, u.email as patient_email,
              ar.consultation_type, ar.appointment_date, ar.appointment_time,
              COUNT(cm.id) as unread_messages
       FROM chat_rooms cr
       JOIN patients p ON cr.patient_id = p.id
       JOIN users u ON p.user_id = u.id
       LEFT JOIN appointment_requests ar ON cr.consultation_id = ar.id
       LEFT JOIN chat_messages cm ON cr.id = cm.chat_room_id AND cm.is_read = false AND cm.sender_type = 'patient'
       WHERE cr.doctor_id = $1 AND cr.status = 'active'
       GROUP BY cr.id, p.name, u.email, ar.consultation_type, ar.appointment_date, ar.appointment_time
       ORDER BY cr.updated_at DESC`,
      [doctorId]
    );

    res.json({ chatRooms: chatRooms.rows });
  } catch (error) {
    console.error('Fetch chat rooms error:', error);
    res.status(500).json({ error: 'Failed to fetch chat rooms' });
  }
});

// Get chat messages for a specific room
router.get('/chat-rooms/:roomId/messages', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const { roomId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    const messages = await pool.query(
      `SELECT * FROM chat_messages 
       WHERE chat_room_id = $1 
       ORDER BY created_at DESC 
       LIMIT $2 OFFSET $3`,
      [roomId, limit, offset]
    );

    // Mark messages as read by doctor
    await pool.query(
      'UPDATE chat_messages SET is_read = true WHERE chat_room_id = $1 AND sender_type = \'patient\'',
      [roomId]
    );

    res.json({ messages: messages.rows.reverse() }); // Reverse to show oldest first
  } catch (error) {
    console.error('Fetch messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Send chat message
router.post('/chat-rooms/:roomId/messages', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const { roomId } = req.params;
    const { message, messageType = 'text' } = req.body;
    const userId = req.user.userId;

    const newMessage = await pool.query(
      `INSERT INTO chat_messages (chat_room_id, sender_id, sender_type, message, message_type, created_at) 
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) RETURNING *`,
      [roomId, userId, 'doctor', message, messageType]
    );

    // Update chat room last activity
    await pool.query(
      'UPDATE chat_rooms SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [roomId]
    );

    res.json({ success: true, message: newMessage.rows[0] });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Start video call
router.post('/video-call/start', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const { patientId, consultationId } = req.body;
    const userId = req.user.userId;
    
    const doctorQuery = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
    const doctorId = doctorQuery.rows[0].id;

    // Generate unique room ID for video call
    const roomId = `video_${Date.now()}_${doctorId}_${patientId}`;
    
    // Create video call session
    const videoCall = await pool.query(
      `INSERT INTO video_calls (room_id, doctor_id, patient_id, consultation_id, status, started_at) 
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) RETURNING *`,
      [roomId, doctorId, patientId, consultationId, 'active']
    );

    res.json({ 
      success: true, 
      roomId: roomId,
      videoCall: videoCall.rows[0] 
    });
  } catch (error) {
    console.error('Start video call error:', error);
    res.status(500).json({ error: 'Failed to start video call' });
  }
});

// End video call
router.post('/video-call/:callId/end', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const { callId } = req.params;
    const { duration, notes } = req.body;

    await pool.query(
      `UPDATE video_calls 
       SET status = $1, ended_at = CURRENT_TIMESTAMP, duration = $2, notes = $3 
       WHERE id = $4`,
      ['completed', duration, notes, callId]
    );

    res.json({ success: true, message: 'Video call ended successfully' });
  } catch (error) {
    console.error('End video call error:', error);
    res.status(500).json({ error: 'Failed to end video call' });
  }
});

// Create prescription
router.post('/prescriptions', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const { patientId, consultationId, medications, instructions, notes } = req.body;
    const userId = req.user.userId;
    
    const doctorQuery = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
    const doctorId = doctorQuery.rows[0].id;

    const prescription = await pool.query(
      `INSERT INTO prescriptions (doctor_id, patient_id, consultation_id, medications, instructions, notes, created_at) 
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP) RETURNING *`,
      [doctorId, patientId, consultationId, JSON.stringify(medications), instructions, notes]
    );

    res.json({ success: true, prescription: prescription.rows[0] });
  } catch (error) {
    console.error('Create prescription error:', error);
    res.status(500).json({ error: 'Failed to create prescription' });
  }
});

// Get prescriptions for patient
router.get('/patients/:patientId/prescriptions', requireAuth, requireRole('doctor'), async (req, res) => {
  try {
    const { patientId } = req.params;
    const userId = req.user.userId;
    
    const doctorQuery = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
    const doctorId = doctorQuery.rows[0].id;

    const prescriptions = await pool.query(
      'SELECT * FROM prescriptions WHERE doctor_id = $1 AND patient_id = $2 ORDER BY created_at DESC',
      [doctorId, patientId]
    );

    res.json({ prescriptions: prescriptions.rows });
  } catch (error) {
    console.error('Fetch prescriptions error:', error);
    res.status(500).json({ error: 'Failed to fetch prescriptions' });
  }
});

export default router;
