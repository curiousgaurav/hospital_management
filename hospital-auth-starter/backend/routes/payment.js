import { Router } from 'express';
import Stripe from 'stripe';
import { requireAuth } from '../middleware/auth.js';
import pool from '../config/database.js';

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Create payment intent for approved appointment requests
router.post('/create-payment-intent', requireAuth, async (req, res) => {
  try {
    const { appointmentRequestId, amount } = req.body;
    const userId = req.user.userId;

    console.log('Creating payment intent:', { appointmentRequestId, amount, userId });

    // Validate amount
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    // Validate appointment request is approved
    const appointmentQuery = await pool.query(
      'SELECT * FROM appointment_requests WHERE id = $1 AND status = $2',
      [appointmentRequestId, 'approved']
    );

    if (!appointmentQuery.rows.length) {
      return res.status(400).json({ error: 'Appointment request not found or not approved' });
    }

    // Get user email
    const userQuery = await pool.query('SELECT email FROM users WHERE id = $1', [userId]);
    if (!userQuery.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Create customer in Stripe
    let customer;
    try {
      customer = await stripe.customers.create({
        email: userQuery.rows[0].email,
        metadata: { userId: userId.toString() }
      });
    } catch (stripeError) {
      console.error('Stripe customer creation error:', stripeError);
      return res.status(500).json({ error: 'Failed to create customer' });
    }

    // Create PaymentIntent with INR support
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert INR to paise
      currency: 'inr', // ✅ Changed to INR currency
      customer: customer.id,
      metadata: {
        userId: userId.toString(),
        appointmentRequestId: appointmentRequestId.toString(),
        amount_inr: amount.toString()
      },
      automatic_payment_methods: {
        enabled: true,
      },
    });

    // Save payment record (linked to appointment request)
    await pool.query(
      `INSERT INTO payments (user_id, appointment_request_id, payment_intent_id, stripe_customer_id, amount, status, currency) 
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [userId, appointmentRequestId, paymentIntent.id, customer.id, amount, 'pending', 'INR']
    );

    console.log('Payment intent created successfully:', paymentIntent.id);

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      appointmentRequestId: appointmentRequestId,
      amount: amount,
      currency: 'INR'
    });

  } catch (error) {
    console.error('Payment intent creation error:', error);
    res.status(500).json({ 
      error: 'Payment processing failed',
      details: error.message 
    });
  }
});

// Confirm payment success
router.post('/confirm-payment', requireAuth, async (req, res) => {
  try {
    const { paymentIntentId } = req.body;
    
    if (!paymentIntentId) {
      return res.status(400).json({ error: 'Payment intent ID required' });
    }

    // Retrieve payment intent from Stripe
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    
    console.log('Payment intent status:', paymentIntent.status);

    if (paymentIntent.status === 'succeeded') {
      // Update payment status
      const paymentUpdate = await pool.query(
        'UPDATE payments SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE payment_intent_id = $2 RETURNING appointment_request_id',
        ['paid', paymentIntentId]
      );

      if (paymentUpdate.rows.length > 0) {
        const appointmentRequestId = paymentUpdate.rows[0].appointment_request_id;
        
        // Update appointment request status to confirmed
        await pool.query(
          'UPDATE appointment_requests SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          ['confirmed', appointmentRequestId]
        );

        res.json({ 
          success: true, 
          message: 'Payment confirmed successfully! Your appointment is now confirmed.',
          paymentIntent: {
            id: paymentIntent.id,
            amount: paymentIntent.amount / 100, // Convert back to INR
            status: paymentIntent.status,
            currency: 'INR'
          },
          appointmentRequestId: appointmentRequestId
        });
      } else {
        res.status(404).json({ error: 'Payment record not found' });
      }
    } else {
      res.status(400).json({ 
        error: 'Payment not completed', 
        status: paymentIntent.status 
      });
    }
  } catch (error) {
    console.error('Payment confirmation error:', error);
    res.status(500).json({ error: 'Payment confirmation failed' });
  }
});

// Test endpoint
router.get('/test', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ 
      message: 'Payment routes working',
      stripeConfigured: !!process.env.STRIPE_SECRET_KEY,
      currency: 'INR',
      system: 'Appointment Request → Management Approval → Payment'
    });
  } catch (error) {
    res.status(500).json({ 
      message: 'Payment routes failing',
      error: error.message 
    });
  }
});

export default router;
