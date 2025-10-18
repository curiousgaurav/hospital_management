import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import pool from '../config/database.js';

const router = Router();

// Get all doctors (for patients to choose from)
router.get('/doctors', requireAuth, async (req, res) => {
  try {
    const doctors = await pool.query(
      'SELECT d.id, d.doctor_id, d.name, d.specialization, d.department FROM doctors d WHERE d.status = $1 ORDER BY d.name',
      ['active']
    );

    res.json({ doctors: doctors.rows });
  } catch (error) {
    console.error('Fetch doctors error:', error);
    res.status(500).json({ error: 'Failed to fetch doctors' });
  }
});

// Submit appointment request (patients only)
router.post('/request', requireAuth, async (req, res) => {
  try {
    const { doctorId, appointmentDate, appointmentTime, consultationType, symptoms, amount } = req.body;
    const userId = req.user.userId;

    // Only patients can request appointments
    if (req.user.userType !== 'patient') {
      return res.status(403).json({ error: 'Only patients can request appointments' });
    }

    // Get patient ID
    const patientResult = await pool.query('SELECT id FROM patients WHERE user_id = $1', [userId]);
    if (!patientResult.rows.length) {
      return res.status(400).json({ error: 'Patient profile not found' });
    }

    const patientId = patientResult.rows[0].id;

    // Validate doctor exists
    const doctorCheck = await pool.query('SELECT * FROM doctors WHERE id = $1 AND status = $2', [doctorId, 'active']);
    if (!doctorCheck.rows.length) {
      return res.status(400).json({ error: 'Invalid doctor selected' });
    }

    // Create appointment request
    const appointmentRequest = await pool.query(
      `INSERT INTO appointment_requests 
       (patient_id, doctor_id, appointment_date, appointment_time, consultation_type, symptoms, amount, currency) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [patientId, doctorId, appointmentDate, appointmentTime, consultationType || 'general', symptoms, amount, 'INR']
    );

    res.json({
      success: true,
      message: 'Appointment request submitted successfully. Waiting for management approval.',
      appointmentRequestId: appointmentRequest.rows[0].id
    });

  } catch (error) {
    console.error('Appointment request error:', error);
    res.status(500).json({ error: 'Failed to submit appointment request' });
  }
});

// Get appointment requests for management
router.get('/requests', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const requests = await pool.query(
      `SELECT ar.*, p.name as patient_name, d.name as doctor_name, u.email as patient_email,
              d.specialization as doctor_specialization
       FROM appointment_requests ar
       JOIN patients p ON ar.patient_id = p.id
       JOIN doctors d ON ar.doctor_id = d.id
       JOIN users u ON p.user_id = u.id
       ORDER BY ar.created_at DESC`
    );

    res.json({ requests: requests.rows });
  } catch (error) {
    console.error('Fetch requests error:', error);
    res.status(500).json({ error: 'Failed to fetch appointment requests' });
  }
});

// Get patient's own appointment requests
router.get('/my-requests', requireAuth, async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const requests = await pool.query(
      `SELECT ar.*, d.name as doctor_name, d.specialization as doctor_specialization
       FROM appointment_requests ar
       JOIN doctors d ON ar.doctor_id = d.id
       JOIN patients p ON ar.patient_id = p.id
       WHERE p.user_id = $1
       ORDER BY ar.created_at DESC`,
      [userId]
    );

    res.json({ requests: requests.rows });
  } catch (error) {
    console.error('Fetch my requests error:', error);
    res.status(500).json({ error: 'Failed to fetch your appointment requests' });
  }
});

// Approve/reject appointment request (management only)
router.put('/requests/:id/status', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const { id } = req.params;
    const { status, managementNotes } = req.body;
    const managementUserId = req.user.userId;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be approved or rejected.' });
    }

    const result = await pool.query(
      `UPDATE appointment_requests 
       SET status = $1, management_notes = $2, approved_by = $3, approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 RETURNING *`,
      [status, managementNotes, managementUserId, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment request not found' });
    }

    res.json({
      success: true,
      message: `Appointment request ${status} successfully`,
      appointmentRequest: result.rows[0]
    });

  } catch (error) {
    console.error('Status update error:', error);
    res.status(500).json({ error: 'Failed to update appointment status' });
  }
});

export default router;
