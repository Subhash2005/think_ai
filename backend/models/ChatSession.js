const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'model', 'system'],
    required: true
  },
  content: {
    type: String,
    required: true
  }
}, { _id: false });

const chatSessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  topic: {
    type: String,
    default: 'General'
  },
  messages: [messageSchema],
  dailySummary: {
    type: String,
    default: ''
  }
}, { timestamps: true });

module.exports = mongoose.model('ChatSession', chatSessionSchema);
