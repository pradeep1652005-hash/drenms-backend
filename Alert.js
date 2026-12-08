const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  alertId: { type: String, required: true, unique: true },
  type: { type: String, required: true },
  userContact: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  locationName: { type: String, required: true },
  status: { 
    type: String, 
    enum: ['Pending', 'Receiving', 'Healer In Progress', 'Rescued'], 
    default: 'Pending' 
  },
  details: { type: String, default: '' },
  time: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Alert', alertSchema);