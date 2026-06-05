const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true
  },
  knowledgeLevel: {
    type: String,
    enum: ['Beginner', 'Intermediate', 'Advanced'],
    default: 'Beginner'
  },
  lastRevisionDate: {
    type: Date,
    default: Date.now
  },
  lastSessionSummary: {
    type: String,
    default: ""
  }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
