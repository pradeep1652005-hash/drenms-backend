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
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ Connected to MongoDB Database successfully!'))
  .catch((err) => console.error('❌ MongoDB Connection Error:', err));

// 1. GET ALL ALERTS
app.get('/api/alerts', async (req, res) => {
  try {
    const alerts = await Alert.find().sort({ createdAt: -1 });
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

// 2. CREATE NEW SOS / PRE-REG ALERT + LIVE SOCKET BROADCAST
app.post('/api/alerts', async (req, res) => {
  try {
    const newAlert = new Alert(req.body);
    const savedAlert = await newAlert.save();

    io.emit('new_sos_request', savedAlert);
    res.status(201).json(savedAlert);
  } catch (err) {
    res.status(400).json({ error: 'Failed to create alert' });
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

    res.json(updatedAlert);
  } catch (err) {
    res.status(400).json({ error: 'Failed to update alert status' });
  }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 DRENMS Backend + Socket.io running on port ${PORT}`);
});