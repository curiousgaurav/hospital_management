import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';

// Import routes
import authRoutes from './routes/auth.js';
import appointmentRoutes from './routes/appointments.js';
import paymentRoutes from './routes/payment.js';
import webhookRoutes from './routes/webhook.js';
import doctorRoutes from './routes/doctor.js';
import managementRoutes from './routes/management.js';

dotenv.config();

const app = express();
const server = createServer(app);

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: ['http://localhost:5173'],
    methods: ['GET', 'POST']
  }
});

app.use(cors({
  origin: ['http://localhost:5173'],
  credentials: true
}));

app.use('/api/webhook', webhookRoutes);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join chat room
  socket.on('join-chat-room', (roomId) => {
    socket.join(roomId);
    console.log(`User ${socket.id} joined room ${roomId}`);
  });

  // Handle chat messages
  socket.on('send-message', (data) => {
    socket.to(data.roomId).emit('receive-message', data);
  });

  // Video call events
  socket.on('start-video-call', (data) => {
    socket.to(data.roomId).emit('incoming-video-call', data);
  });

  socket.on('accept-video-call', (data) => {
    socket.to(data.roomId).emit('video-call-accepted', data);
  });

  socket.on('video-call-signal', (data) => {
    socket.to(data.roomId).emit('video-call-signal', data);
  });

  socket.on('end-video-call', (data) => {
    socket.to(data.roomId).emit('video-call-ended', data);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Make io accessible in routes
app.set('io', io);

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Hospital API - Complete with Chat & Video Features',
    timestamp: new Date().toISOString(),
    features: {
      authentication: 'Active',
      appointments: 'Active', 
      payments: 'Stripe + INR',
      doctorDashboard: 'Active',
      managementDashboard: 'Active',
      realTimeChat: 'Active',
      videoCalls: 'Active'
    }
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/management', managementRoutes);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Hospital Management API running on port ${PORT}`);
  console.log(`💬 Real-time Chat: Active`);
  console.log(`📹 Video Calls: Active`);
  console.log(`👨‍⚕️ Doctor Dashboard: Complete with all features`);
});

export default app;
