import React, { useState, useRef, useEffect } from 'react';
import { X, MessageCircle, Send, Bot, User, Loader2 } from 'lucide-react';
import { createTripChat, sendChatMessage, generateLocalChatFallback } from '../services/gemini';
import './ChatPanel.css';

const SUGGESTIONS = [
  "What should I wear today?",
  "Best photo spots?",
  "Any vegetarian food nearby?",
  "How long at stop 1?"
];

export default function ChatPanel({ itinerary, apiKey, language, onOpenSettings }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'ai', text: "I'm your local guide! Ask me anything about your stops — what to wear, where to eat, parking, best photo spots, or anything else." }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Reset chat when itinerary changes
  useEffect(() => {
    chatRef.current = null;
    setMessages([{ role: 'ai', text: "I'm your local guide! Ask me anything about your stops — what to wear, where to eat, parking, best photo spots, or anything else." }]);
  }, [itinerary]);

  useEffect(() => {
    if (isOpen && itinerary && apiKey && !chatRef.current) {
      chatRef.current = createTripChat(itinerary, language, apiKey);
    }
  }, [isOpen, itinerary, apiKey, language]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isTyping) return;
    setMessages(prev => [...prev, { role: 'user', text }]);
    setInput('');
    setIsTyping(true);
    try {
      let reply;
      if (!apiKey) {
        // Simulated AI response delay for premium local guide experience
        await new Promise(resolve => setTimeout(resolve, 600));
        reply = generateLocalChatFallback(text, itinerary, language);
      } else {
        if (!chatRef.current) {
          chatRef.current = createTripChat(itinerary, language, apiKey);
        }
        if (chatRef.current) {
          reply = await sendChatMessage(chatRef.current, text);
        } else {
          // Fallback if chat creation failed
          reply = generateLocalChatFallback(text, itinerary, language);
        }
      }
      setMessages(prev => [...prev, { role: 'ai', text: reply }]);
    } catch {
      setMessages(prev => [...prev, { role: 'ai', text: 'Sorry, I ran into an issue. Please try again!' }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      <button
        className={`chat-fab ${isOpen ? 'chat-fab--active' : ''}`}
        onClick={() => setIsOpen(o => !o)}
        title="Ask your AI Guide"
      >
        {isOpen ? <X size={22} /> : <MessageCircle size={22} />}
        {!isOpen && <span className="chat-fab-label">AI</span>}
      </button>

      {isOpen && (
        <div className="chat-panel">
          <div className="chat-panel-header">
            <div className="chat-panel-title">
              <Bot size={17} />
              <span>AI Local Guide</span>
              <span className={`chat-online-dot ${!apiKey ? 'demo-mode' : ''}`} title={!apiKey ? "Running in Local Demo Mode" : "Online"} />
            </div>
            <button className="modal-close" onClick={() => setIsOpen(false)}><X size={15} /></button>
          </div>

          {!apiKey && (
            <div className="chat-demo-banner">
              <span>Running in <strong>Local Demo Mode</strong>. Answers are generated offline.</span>
              <button className="chat-demo-link" onClick={onOpenSettings}>
                ⚙️ Configure API Key for full AI
              </button>
            </div>
          )}

          <div className="chat-messages">
            {messages.map((msg, i) => (
              <div key={i} className={`chat-msg chat-msg--${msg.role}`}>
                <div className="chat-msg-avatar">
                  {msg.role === 'ai' ? <Bot size={13} /> : <User size={13} />}
                </div>
                <div className="chat-msg-bubble">{msg.text}</div>
              </div>
            ))}
            {isTyping && (
              <div className="chat-msg chat-msg--ai">
                <div className="chat-msg-avatar"><Bot size={13} /></div>
                <div className="chat-msg-bubble chat-typing">
                  <span /><span /><span />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {messages.length <= 1 && (
            <div className="chat-suggestions">
              {SUGGESTIONS.map((s, i) => (
                <button
                  key={i}
                  className="chat-chip"
                  onClick={() => { setInput(s); inputRef.current?.focus(); }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <div className="chat-input-row">
            <input
              ref={inputRef}
              className="chat-input"
              placeholder="Ask your guide..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            />
            <button
              className="chat-send-btn"
              onClick={handleSend}
              disabled={!input.trim() || isTyping}
            >
              {isTyping ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
