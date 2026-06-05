const Groq = require('groq-sdk');
const mongoose = require('mongoose');
const ChatSession = require('../models/ChatSession');
const User = require('../models/User');
const systemPrompt = require('../services/systemPrompt');

// Initialize Groq SDK
let groq;
try {
  groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
  });
} catch (e) {
  console.warn("Could not initialize Groq. Is GROQ_API_KEY set?");
}

// In-memory fallback if MongoDB connection fails locally
const memorySessions = {};
const memoryUsers = {};
const generateId = () => Math.random().toString(36).substring(2, 15);

exports.sendMessage = async (req, res) => {
  try {
    let { userId, sessionId, message } = req.body;
    const isDbConnected = mongoose.connection.readyState === 1;

    let user;
    let session;
    let userKnowledgeLevel = 'Beginner';
    let lastSummary = '';

    if (isDbConnected) {
      // --- MongoDB Logic ---
      if (userId && userId !== 'null' && userId !== 'undefined') {
        try { user = await User.findById(userId); } catch (e) {}
      }
      if (!user) {
        user = await User.create({ username: 'learner_' + Date.now() });
      }
      userKnowledgeLevel = user.knowledgeLevel;
      lastSummary = user.lastSessionSummary;
      userId = user._id.toString();

      if (sessionId && sessionId !== 'null' && sessionId !== 'undefined') {
        try { session = await ChatSession.findById(sessionId); } catch (e) {}
      }
      if (!session) {
        session = await ChatSession.create({ userId: user._id });
      }
      sessionId = session._id.toString();
    } else {
      // --- Fallback Memory Logic (for local testing without DB) ---
      if (!userId || userId === 'null' || userId === 'undefined' || !memoryUsers[userId]) {
        userId = 'learner_' + generateId();
        memoryUsers[userId] = { knowledgeLevel: 'Beginner', lastSessionSummary: '' };
      }
      userKnowledgeLevel = memoryUsers[userId].knowledgeLevel;
      lastSummary = memoryUsers[userId].lastSessionSummary;

      if (!sessionId || sessionId === 'null' || sessionId === 'undefined' || !memorySessions[sessionId]) {
        sessionId = 'session_' + generateId();
        memorySessions[sessionId] = { userId, messages: [] };
      }
      session = memorySessions[sessionId];
    }

    if (!groq) {
      return res.status(500).json({ error: 'Groq API not configured. Please set GROQ_API_KEY in .env' });
    }

    // Check for "Finished" keyword
    const msgLower = message.trim().toLowerCase();
    if (msgLower === 'finished' || msgLower === 'i am finished' || msgLower === 'done for today') {
      
      const summaryHistory = session.messages.map(msg => ({
        role: msg.role === 'model' ? 'assistant' : 'user',
        content: msg.content
      }));
      summaryHistory.push({
        role: 'user', 
        content: "Summarize the key concepts I learned in this session in 2-3 sentences. I will use this to revise tomorrow."
      });

      const summaryCompletion = await groq.chat.completions.create({
        messages: summaryHistory,
        model: "llama-3.1-8b-instant",
        temperature: 0.3,
        max_tokens: 200,
      });

      const summary = summaryCompletion.choices[0]?.message?.content || "Learned various concepts today.";
      
      const aiGoodbyeMessage = "Great job today! I've saved a summary of what we learned. Tomorrow, we will start with a quick revision quiz based on this. Have a good rest!";
      
      session.messages.push({ role: 'user', content: message });
      session.messages.push({ role: 'model', content: aiGoodbyeMessage });

      // Save Summary
      if (isDbConnected) {
        user.lastSessionSummary = summary;
        user.lastRevisionDate = Date.now();
        await user.save();
        await session.save();
      } else {
        memoryUsers[userId].lastSessionSummary = summary;
      }

      return res.json({
        sessionId,
        userId,
        userKnowledgeLevel,
        aiMessage: aiGoodbyeMessage,
        messages: session.messages
      });
    }

    // Normal chat flow
    let promptExtension = `\n\nThe user's current knowledge level is: ${userKnowledgeLevel}.`;
    
    if (session.messages.length === 0 && lastSummary) {
      promptExtension += `\n\nThe user's previous session summary was: "${lastSummary}". Start by asking a question regarding this past topic to test their retention before moving on to new concepts.`;
    }

    const messages = [
      {
        role: "system",
        content: systemPrompt + promptExtension
      }
    ];

    session.messages.forEach(msg => {
      messages.push({
        role: msg.role === 'model' ? 'assistant' : 'user',
        content: msg.content
      });
    });

    messages.push({
      role: "user",
      content: message
    });

    const completion = await groq.chat.completions.create({
      messages: messages,
      model: "llama-3.1-8b-instant", 
      temperature: 0.7,
      max_tokens: 1024,
    });

    const aiMessage = completion.choices[0]?.message?.content || "";

    session.messages.push({ role: 'user', content: message });
    session.messages.push({ role: 'model', content: aiMessage });
    
    if (isDbConnected) {
      await session.save();
    }

    res.json({
      sessionId,
      userId,
      userKnowledgeLevel,
      aiMessage,
      messages: session.messages
    });

  } catch (error) {
    console.error("Chat Error:", error);
    res.status(500).json({ error: 'Failed to process message. Make sure API key is correct.' });
  }
};

exports.getSessions = async (req, res) => {
  try {
    const { userId } = req.params;
    const isDbConnected = mongoose.connection.readyState === 1;
    let sessions = [];
    if (isDbConnected) {
        sessions = await ChatSession.find({ userId }).sort({ updatedAt: -1 });
    } else {
        sessions = Object.values(memorySessions).filter(s => s.userId === userId);
    }
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
};
