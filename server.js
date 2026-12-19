const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const Alert = require('./models/Alert');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT']
  }
});

io.on('connection', (socket) => {
  console.log('🔌 Client connected via Socket.io:', socket.id);

  socket.on('disconnect', () => {
    console.log('❌ Client disconnected:', socket.id);
  });
});

// MongoDB Connection
if (!process.env.MONGO_URI) {
  console.error('❌ MONGO_URI is missing in environment variables');
} else {
  mongoose
    .connect(process.env.MONGO_URI)
    .then(() => console.log('✅ Connected to MongoDB Database successfully!'))
    .catch((err) => console.error('❌ MongoDB Connection Error:', err.message));
}

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    dbState: mongoose.connection.readyState
  });
});

// 1. GET ALL ALERTS
app.get('/api/alerts', async (req, res) => {
  try {
    const alerts = await Alert.find().sort({ createdAt: -1 });
    res.json(alerts);
  } catch (err) {
    console.error('❌ GET /api/alerts error:', err);
    res.status(500).json({ error: 'Failed to fetch alerts', message: err.message });
  }
});

// 2. CREATE NEW SOS / PRE-REG ALERT + LIVE SOCKET BROADCAST
app.post('/api/alerts', async (req, res) => {
  try {
    const body = req.body || {};
    const generatedId = String(body.alertId || body.sosId || body.id || `SOS-${Date.now()}`).trim();
    const resolvedContact = String(body.userContact || body.contact || body.phone || '9999999999').trim();
    const resolvedLocation = String(body.locationName || body.spot || body.location || 'Live GPS Location Spot').trim();
    const resolvedLat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 11.82529;
    const resolvedLng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 77.93439;
    const resolvedStatus = ['Pending', 'Receiving', 'In Progress', 'Healer In Progress', 'Rescued'].includes(body.status)
      ? body.status
      : 'Pending';

    const doc = {
      ...body,
      alertId: generatedId,
      sosId: String(body.sosId || generatedId).trim(),
      id: String(body.id || generatedId).trim(),
      name: body.name || 'Emergency Instant User',
      phone: resolvedContact,
      userContact: resolvedContact,
      type: body.type || body.alertType || body.category || 'Instant SOS',
      priority: body.priority || 'High',
      lat: resolvedLat,
      lng: resolvedLng,
      spot: resolvedLocation,
      locationName: resolvedLocation,
      status: resolvedStatus,
      details: body.details || '',
      notes: body.notes || '',
      otp: String(body.otp || '4829'),
      time: body.time || new Date().toLocaleTimeString('en-IN', { hour12: true })
    };

    const savedAlert = await Alert.findOneAndUpdate(
      { alertId: generatedId },
      { $setOnInsert: doc },
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    );

    io.emit('new_sos_request', savedAlert);
    return res.status(201).json(savedAlert);
  } catch (err) {
    console.error('❌ POST /api/alerts error:', err);
    if (err.name === 'ValidationError' || err.name === 'CastError' || err.code === 11000) {
      return res.status(400).json({ error: 'Failed to create alert', message: err.message });
    }
    return res.status(500).json({ error: 'Failed to create alert', message: err.message });
  }
});

// 3. UPDATE ALERT STATUS + LIVE SOCKET BROADCAST
app.put('/api/alerts/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    const updatedAlert = await Alert.findOneAndUpdate(
      { $or: [{ alertId: targetId }, { id: targetId }, { sosId: targetId }] },
      { status: req.body.status },
      { new: true }
    );

    if (!updatedAlert) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    io.emit('update_sos_status', {
      targetId: updatedAlert.alertId || updatedAlert.id || updatedAlert.sosId,
      status: updatedAlert.status,
      alert: updatedAlert
    });

    return res.json(updatedAlert);
  } catch (err) {
    console.error('❌ PUT /api/alerts/:id error:', err);
    return res.status(400).json({ error: 'Failed to update alert status', message: err.message });
  }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 DRENMS Backend + Socket.io running on port ${PORT}`);
});