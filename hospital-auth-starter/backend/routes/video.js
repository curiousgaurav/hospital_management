import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import twilio from 'twilio';
import pool from '../config/database.js';

const router = Router();
const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

// Create video room and generate access token
router.post('/create-room', requireAuth, async (req, res) => {
  try {
    const { consultationId } = req.body;
    const userId = req.user.userId;
    const userType = req.user.userType;

    // Verify consultation access and payment
    const consultation = await pool.query(`
      SELECT c.*, p.user_id as patient_user_id, d.user_id as doctor_user_id,
             p.name as patient_name, d.name as doctor_name
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      JOIN doctors d ON c.doctor_id = d.id
      WHERE c.id = $1 AND c.payment_status = 'paid'
    `, [consultationId]);

    if (!consultation.rows.length) {
      return res.status(404).json({ message: 'Consultation not found or not paid' });
    }

    const consult = consultation.rows[0];
    const hasAccess = (userType === 'patient' && userId === consult.patient_user_id) ||
                     (userType === 'doctor' && userId === consult.doctor_user_id);

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Create or get existing room
    let room;
    if (!consult.room_id) {
      try {
        room = await client.video.v1.rooms.create({
          uniqueName: `consultation_${consultationId}`,
          type: 'peer-to-peer',
          maxParticipants: 2
        });

        await pool.query(
          'UPDATE consultations SET room_id = $1 WHERE id = $2',
          [room.sid, consultationId]
        );
      } catch (error) {
        console.error('Twilio room creation error:', error);
        return res.status(500).json({ message: 'Failed to create video room' });
      }
    } else {
      try {
        room = await client.video.v1.rooms(consult.room_id).fetch();
      } catch (error) {
        // Room might be expired, create new one
        room = await client.video.v1.rooms.create({
          uniqueName: `consultation_${consultationId}_${Date.now()}`,
          type: 'peer-to-peer',
          maxParticipants: 2
        });

        await pool.query(
          'UPDATE consultations SET room_id = $1 WHERE id = $2',
          [room.sid, consultationId]
        );
      }
    }

    // Generate access token
    const { AccessToken } = twilio.jwt;
    const { VideoGrant } = AccessToken;

    const token = new AccessToken(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_API_KEY,
      process.env.TWILIO_API_SECRET,
      { identity: `${userType}_${userId}` }
    );

    const videoGrant = new VideoGrant({
      room: room.uniqueName
    });

    token.addGrant(videoGrant);

    // Update consultation status
    if (consult.status === 'scheduled') {
      await pool.query(
        'UPDATE consultations SET status = $1, started_at = CURRENT_TIMESTAMP WHERE id = $2',
        ['active', consultationId]
      );
    }

    res.json({
      roomName: room.uniqueName,
      roomSid: room.sid,
      accessToken: token.toJwt(),
      participantName: userType === 'patient' ? consult.patient_name : consult.doctor_name,
      consultationId
    });
  } catch (error) {
    console.error('Create video room error:', error);
    res.status(500).json({ message: 'Failed to create video room' });
  }
});

// End video consultation
router.post('/end-consultation', requireAuth, async (req, res) => {
  try {
    const { consultationId, duration } = req.body;
    const userId = req.user.userId;

    // Verify access
    const consultation = await pool.query(`
      SELECT c.*, p.user_id as patient_user_id, d.user_id as doctor_user_id
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      JOIN doctors d ON c.doctor_id = d.id
      WHERE c.id = $1
    `, [consultationId]);

    if (!consultation.rows.length) {
      return res.status(404).json({ message: 'Consultation not found' });
    }

    const consult = consultation.rows[0];
    const hasAccess = userId === consult.patient_user_id || userId === consult.doctor_user_id;

    if (!hasAccess) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // End Twilio room
    if (consult.room_id) {
      try {
        await client.video.v1.rooms(consult.room_id).update({ status: 'completed' });
      } catch (error) {
        console.error('Error ending Twilio room:', error);
      }
    }

    // Update consultation
    await pool.query(
      'UPDATE consultations SET status = $1, ended_at = CURRENT_TIMESTAMP, duration_minutes = $2 WHERE id = $3',
      ['completed', duration || 0, consultationId]
    );

    res.json({ success: true, message: 'Consultation ended successfully' });
  } catch (error) {
    console.error('End consultation error:', error);
    res.status(500).json({ message: 'Failed to end consultation' });
  }
});

// Get active video consultations
router.get('/active', requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const userType = req.user.userType;

    let query;
    if (userType === 'patient') {
      query = `
        SELECT c.*, d.name as doctor_name, d.specialization
        FROM consultations c
        JOIN patients p ON c.patient_id = p.id
        JOIN doctors d ON c.doctor_id = d.id
        WHERE p.user_id = $1 AND c.status IN ('scheduled', 'active') 
        AND c.consultation_type IN ('video', 'audio') AND c.payment_status = 'paid'
        ORDER BY c.scheduled_at ASC
      `;
    } else if (userType === 'doctor') {
      query = `
        SELECT c.*, pat.name as patient_name
        FROM consultations c
        JOIN doctors d ON c.doctor_id = d.id
        JOIN patients pat ON c.patient_id = pat.id
        WHERE d.user_id = $1 AND c.status IN ('scheduled', 'active') 
        AND c.consultation_type IN ('video', 'audio') AND c.payment_status = 'paid'
        ORDER BY c.scheduled_at ASC
      `;
    }

    const consultations = await pool.query(query, [userId]);
    res.json(consultations.rows);
  } catch (error) {
    console.error('Get active consultations error:', error);
    res.status(500).json({ message: 'Failed to fetch active consultations' });
  }
});

// Get consultation history
router.get('/history', requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const userType = req.user.userType;

    let query;
    if (userType === 'patient') {
      query = `
        SELECT c.*, d.name as doctor_name, d.specialization
        FROM consultations c
        JOIN patients p ON c.patient_id = p.id
        JOIN doctors d ON c.doctor_id = d.id
        WHERE p.user_id = $1 AND c.status = 'completed'
        ORDER BY c.ended_at DESC
        LIMIT 20
      `;
    } else if (userType === 'doctor') {
      query = `
        SELECT c.*, pat.name as patient_name
        FROM consultations c
        JOIN doctors d ON c.doctor_id = d.id
        JOIN patients pat ON c.patient_id = pat.id
        WHERE d.user_id = $1 AND c.status = 'completed'
        ORDER BY c.ended_at DESC
        LIMIT 20
      `;
    }

    const consultations = await pool.query(query, [userId]);
    res.json(consultations.rows);
  } catch (error) {
    console.error('Get consultation history error:', error);
    res.status(500).json({ message: 'Failed to fetch consultation history' });
  }
});

export default router;
