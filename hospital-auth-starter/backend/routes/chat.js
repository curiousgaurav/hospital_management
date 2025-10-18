import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import pool from '../config/database.js';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
const upload = multer({ dest: 'uploads/' });

// Create chat room for consultation
router.post('/create-room', requireAuth, async (req, res) => {
  try {
    const { consultationId } = req.body;
    const userId = req.user.userId;

    // Verify consultation belongs to user and is paid
    const consultation = await pool.query(`
      SELECT c.*, p.user_id as patient_user_id, d.user_id as doctor_user_id
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      JOIN doctors d ON c.doctor_id = d.id
      WHERE c.id = $1 AND c.payment_status = 'paid'
    `, [consultationId]);

    if (!consultation.rows.length) {
      return res.status(404).json({ message: 'Consultation not found or not paid' });
    }

    const consult = consultation.rows[0];
    const hasAccess = userId === consult.patient_user_id || userId === consult.doctor_user_id;

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check if room already exists
    const existingRoom = await pool.query(
      'SELECT * FROM chat_rooms WHERE consultation_id = $1',
      [consultationId]
    );

    if (existingRoom.rows.length > 0) {
      return res.json(existingRoom.rows[0]);
    }

    // Create new chat room
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // 24 hour chat access

    const room = await pool.query(`
      INSERT INTO chat_rooms (patient_id, doctor_id, consultation_id, expires_at, status)
      VALUES ($1, $2, $3, $4, 'active')
      RETURNING *
    `, [consult.patient_id, consult.doctor_id, consultationId, expiresAt]);

    res.json(room.rows[0]);
  } catch (error) {
    console.error('Create chat room error:', error);
    res.status(500).json({ message: 'Failed to create chat room' });
  }
});

// Get user's chat rooms
router.get('/rooms', requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const userType = req.user.userType;

    let query;
    if (userType === 'patient') {
      query = `
        SELECT cr.*, d.name as doctor_name, d.specialization, c.consultation_type, c.amount,
               (SELECT COUNT(*) FROM chat_messages WHERE room_id = cr.id AND sender_type = 'doctor' AND is_read = false) as unread_count,
               (SELECT content FROM chat_messages WHERE room_id = cr.id ORDER BY created_at DESC LIMIT 1) as last_message,
               (SELECT created_at FROM chat_messages WHERE room_id = cr.id ORDER BY created_at DESC LIMIT 1) as last_message_time
        FROM chat_rooms cr
        JOIN patients p ON cr.patient_id = p.id
        JOIN doctors d ON cr.doctor_id = d.id
        JOIN consultations c ON cr.consultation_id = c.id
        WHERE p.user_id = $1 AND cr.status = 'active' AND cr.expires_at > NOW()
        ORDER BY cr.created_at DESC
      `;
    } else if (userType === 'doctor') {
      query = `
        SELECT cr.*, pat.name as patient_name, c.consultation_type, c.amount,
               (SELECT COUNT(*) FROM chat_messages WHERE room_id = cr.id AND sender_type = 'patient' AND is_read = false) as unread_count,
               (SELECT content FROM chat_messages WHERE room_id = cr.id ORDER BY created_at DESC LIMIT 1) as last_message,
               (SELECT created_at FROM chat_messages WHERE room_id = cr.id ORDER BY created_at DESC LIMIT 1) as last_message_time
        FROM chat_rooms cr
        JOIN doctors d ON cr.doctor_id = d.id
        JOIN patients pat ON cr.patient_id = pat.id
        JOIN consultations c ON cr.consultation_id = c.id
        WHERE d.user_id = $1 AND cr.status = 'active' AND cr.expires_at > NOW()
        ORDER BY cr.created_at DESC
      `;
    } else {
      return res.status(403).json({ message: 'Access denied' });
    }

    const rooms = await pool.query(query, [userId]);
    res.json(rooms.rows);
  } catch (error) {
    console.error('Get chat rooms error:', error);
    res.status(500).json({ message: 'Failed to fetch chat rooms' });
  }
});

// Get chat messages for a room
router.get('/messages/:roomId', requireAuth, async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.userId;
    const { page = 1, limit = 50 } = req.query;

    // Verify room access
    const hasAccess = await verifyRoomAccess(roomId, userId, req.user.userType);
    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const offset = (page - 1) * limit;
    const messages = await pool.query(`
      SELECT cm.*, u.email as sender_email 
      FROM chat_messages cm
      JOIN users u ON cm.sender_id = u.id
      WHERE cm.room_id = $1
      ORDER BY cm.created_at DESC
      LIMIT $2 OFFSET $3
    `, [roomId, limit, offset]);

    res.json(messages.rows.reverse()); // Reverse to show oldest first
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ message: 'Failed to fetch messages' });
  }
});

// Mark messages as read
router.post('/mark-read', requireAuth, async (req, res) => {
  try {
    const { roomId } = req.body;
    const userId = req.user.userId;

    // Verify room access
    const hasAccess = await verifyRoomAccess(roomId, userId, req.user.userType);
    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await pool.query(`
      UPDATE chat_messages 
      SET is_read = true 
      WHERE room_id = $1 AND sender_id != $2
    `, [roomId, userId]);

    res.json({ success: true });
  } catch (error) {
    console.error('Mark messages read error:', error);
    res.status(500).json({ message: 'Failed to mark messages as read' });
  }
});

// Upload file for chat
router.post('/upload', requireAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const fileInfo = {
      originalName: req.file.originalname,
      filename: req.file.filename,
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: fileUrl
    };

    res.json(fileInfo);
  } catch (error) {
    console.error('File upload error:', error);
    res.status(500).json({ message: 'File upload failed' });
  }
});

// Helper function to verify room access
async function verifyRoomAccess(roomId, userId, userType) {
  try {
    let query;
    if (userType === 'patient') {
      query = 'SELECT 1 FROM chat_rooms cr JOIN patients p ON cr.patient_id = p.id WHERE cr.id = $1 AND p.user_id = $2';
    } else if (userType === 'doctor') {
      query = 'SELECT 1 FROM chat_rooms cr JOIN doctors d ON cr.doctor_id = d.id WHERE cr.id = $1 AND d.user_id = $2';
    } else {
      return false;
    }

    const result = await pool.query(query, [roomId, userId]);
    return result.rows.length > 0;
  } catch (error) {
    console.error('Room access verification error:', error);
    return false;
  }
}

export default router;
