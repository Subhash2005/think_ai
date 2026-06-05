import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import ReactMarkdown from 'react-markdown'
import './index.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/chat';

function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sessionId, setSessionId] = useState(null)
  const [userId, setUserId] = useState(null)
  const [knowledgeLevel, setKnowledgeLevel] = useState('Beginner')
  
  const messagesEndRef = useRef(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading])

  // Initial greeting
  useEffect(() => {
    setMessages([
      { role: 'model', content: "Hello! I'm your ThinkLearn AI Tutor. I'm here to help you understand concepts deeply, not just memorize them. What would you like to learn today?" }
    ])
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const userMsg = input.trim()
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: userMsg }])
    setIsLoading(true)

    try {
      const response = await axios.post(`${API_URL}/send`, {
        userId,
        sessionId,
        message: userMsg
      })

      if (response.data) {
        setSessionId(response.data.sessionId)
        setUserId(response.data.userId)
        setKnowledgeLevel(response.data.userKnowledgeLevel)
        
        // We just add the latest model message, or replace all to be safe
        setMessages(response.data.messages)
      }
    } catch (error) {
      console.error("Error sending message:", error)
      setMessages(prev => [...prev, { role: 'model', content: "Sorry, I'm having trouble connecting right now. Please try again." }])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="app-container">
      <header className="header">
        <h1>ThinkLearn AI</h1>
        {userId && (
          <div className="level-badge">
            Level: {knowledgeLevel}
          </div>
        )}
      </header>

      <div className="chat-area">
        {messages.map((msg, idx) => (
          <div key={idx} className={`message-wrapper ${msg.role}`}>
            <div className="message-bubble">
              <ReactMarkdown>{msg.content}</ReactMarkdown>
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="message-wrapper model">
            <div className="typing-indicator">
              <div className="dot"></div>
              <div className="dot"></div>
              <div className="dot"></div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form className="input-area" onSubmit={handleSubmit}>
        <input 
          type="text" 
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question or reply..."
          disabled={isLoading}
        />
        <button type="submit" disabled={isLoading || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  )
}

export default App
