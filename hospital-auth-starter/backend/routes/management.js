import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import pool from '../config/database.js';

const router = Router();

// Management Dashboard Statistics
router.get('/dashboard-stats', requireAuth, requireRole('management'), async (req, res) => {
  try {
    // Total patients
    const totalPatients = await pool.query('SELECT COUNT(*) as count FROM patients');

    // Total doctors
    const totalDoctors = await pool.query('SELECT COUNT(*) as count FROM doctors WHERE status = $1', ['active']);

    // Total appointments
    const totalAppointments = await pool.query('SELECT COUNT(*) as count FROM appointment_requests');

    // Today's appointments
    const todayAppointments = await pool.query(
      'SELECT COUNT(*) as count FROM appointment_requests WHERE appointment_date = CURRENT_DATE'
    );

    // Pending approvals
    const pendingApprovals = await pool.query(
      'SELECT COUNT(*) as count FROM appointment_requests WHERE status = $1', ['pending']
    );

    // Revenue this month
    const monthRevenue = await pool.query(
      'SELECT COALESCE(SUM(amount), 0) as revenue FROM appointment_requests WHERE status = \'confirmed\' AND DATE_TRUNC(\'month\', appointment_date) = DATE_TRUNC(\'month\', CURRENT_DATE)'
    );

    // Revenue by doctor this month
    const revenueByDoctor = await pool.query(
      `SELECT d.name, COALESCE(SUM(ar.amount), 0) as revenue
       FROM doctors d
       LEFT JOIN appointment_requests ar ON d.id = ar.doctor_id 
         AND ar.status = 'confirmed' 
         AND DATE_TRUNC('month', ar.appointment_date) = DATE_TRUNC('month', CURRENT_DATE)
       GROUP BY d.id, d.name
       ORDER BY revenue DESC`
    );

    // Appointment status breakdown
    const appointmentStatusBreakdown = await pool.query(
      'SELECT status, COUNT(*) as count FROM appointment_requests GROUP BY status'
    );

    // Recent registrations (last 30 days)
    const recentRegistrations = await pool.query(
      'SELECT COUNT(*) as count FROM users WHERE created_at >= CURRENT_DATE - INTERVAL \'30 days\''
    );

    res.json({
      totalPatients: parseInt(totalPatients.rows[0].count),
      totalDoctors: parseInt(totalDoctors.rows[0].count),
      totalAppointments: parseInt(totalAppointments.rows[0].count),
      todayAppointments: parseInt(todayAppointments.rows[0].count),
      pendingApprovals: parseInt(pendingApprovals.rows[0].count),
      monthRevenue: parseFloat(monthRevenue.rows[0].revenue),
      revenueByDoctor: revenueByDoctor.rows,
      appointmentStatusBreakdown: appointmentStatusBreakdown.rows,
      recentRegistrations: parseInt(recentRegistrations.rows[0].count)
    });

  } catch (error) {
    console.error('Management dashboard stats error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard statistics' });
  }
});

// Get all patients with detailed information
router.get('/patients', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const patients = await pool.query(
      `SELECT p.*, u.email, u.created_at as registered_date,
              COUNT(ar.id) as total_appointments,
              COALESCE(SUM(CASE WHEN ar.status = 'confirmed' THEN ar.amount ELSE 0 END), 0) as total_spent,
              MAX(ar.appointment_date) as last_appointment
       FROM patients p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN appointment_requests ar ON p.id = ar.patient_id
       GROUP BY p.id, u.email, u.created_at
       ORDER BY u.created_at DESC`
    );

    res.json({ patients: patients.rows });
  } catch (error) {
    console.error('Fetch all patients error:', error);
    res.status(500).json({ error: 'Failed to fetch patients' });
  }
});

// Get all doctors with detailed information
router.get('/doctors', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const doctors = await pool.query(
      `SELECT d.*, u.email, u.created_at as joined_date,
              COUNT(ar.id) as total_appointments,
              COALESCE(SUM(CASE WHEN ar.status = 'confirmed' THEN ar.amount ELSE 0 END), 0) as total_revenue,
              COUNT(DISTINCT ar.patient_id) as unique_patients
       FROM doctors d
       JOIN users u ON d.user_id = u.id
       LEFT JOIN appointment_requests ar ON d.id = ar.doctor_id
       GROUP BY d.id, u.email, u.created_at
       ORDER BY total_revenue DESC`
    );

    res.json({ doctors: doctors.rows });
  } catch (error) {
    console.error('Fetch all doctors error:', error);
    res.status(500).json({ error: 'Failed to fetch doctors' });
  }
});

// Get all appointments with filters
router.get('/appointments', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const { status, date, doctorId } = req.query;
    
    let query = `
      SELECT ar.*, p.name as patient_name, d.name as doctor_name, u.email as patient_email,
             d.specialization as doctor_specialization
      FROM appointment_requests ar
      JOIN patients p ON ar.patient_id = p.id
      JOIN doctors d ON ar.doctor_id = d.id
      JOIN users u ON p.user_id = u.id
      WHERE 1=1
    `;
    
    const params = [];
    let paramCount = 0;

    if (status) {
      paramCount++;
      query += ` AND ar.status = $${paramCount}`;
      params.push(status);
    }

    if (date) {
      paramCount++;
      query += ` AND ar.appointment_date = $${paramCount}`;
      params.push(date);
    }

    if (doctorId) {
      paramCount++;
      query += ` AND ar.doctor_id = $${paramCount}`;
      params.push(doctorId);
    }

    query += ' ORDER BY ar.created_at DESC';

    const appointments = await pool.query(query, params);

    res.json({ appointments: appointments.rows });
  } catch (error) {
    console.error('Fetch appointments error:', error);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

// Analytics - Monthly revenue trends
router.get('/analytics/revenue-trends', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const revenueTrends = await pool.query(
      `SELECT 
         DATE_TRUNC('month', appointment_date) as month,
         COUNT(*) as appointments,
         SUM(amount) as revenue
       FROM appointment_requests 
       WHERE status = 'confirmed' 
         AND appointment_date >= CURRENT_DATE - INTERVAL '12 months'
       GROUP BY DATE_TRUNC('month', appointment_date)
       ORDER BY month`
    );

    res.json({ revenueTrends: revenueTrends.rows });
  } catch (error) {
    console.error('Revenue trends error:', error);
    res.status(500).json({ error: 'Failed to fetch revenue trends' });
  }
});

// Analytics - Doctor performance
router.get('/analytics/doctor-performance', requireAuth, requireRole('management'), async (req, res) => {
  try {
    const doctorPerformance = await pool.query(
      `SELECT 
         d.name, d.specialization,
         COUNT(ar.id) as total_appointments,
         COUNT(DISTINCT ar.patient_id) as unique_patients,
         AVG(ar.amount) as avg_consultation_fee,
         SUM(CASE WHEN ar.status = 'confirmed' THEN ar.amount ELSE 0 END) as total_revenue
       FROM doctors d
       LEFT JOIN appointment_requests ar ON d.id = ar.doctor_id
       GROUP BY d.id, d.name, d.specialization
       ORDER BY total_revenue DESC`
    );

    res.json({ doctorPerformance: doctorPerformance.rows });
  } catch (error) {
    console.error('Doctor performance error:', error);
    res.status(500).json({ error: 'Failed to fetch doctor performance' });
  }
});

export default router;
