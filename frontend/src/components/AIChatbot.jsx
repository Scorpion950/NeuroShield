import React, { useState, useRef, useEffect } from 'react';
import { chatApi } from '../api/client';
import { MessageCircle, X, Send, Bot, User, Shield } from 'lucide-react';

const SUGGESTED_PROMPTS = [
  { label: 'Top threats today', text: 'What are my top threats today?' },
  { label: 'Current risk level', text: 'What is the current risk level?' },
  { label: 'IPs to block', text: 'Which IPs should I block?' },
  { label: 'Daily summary', text: "Summarize today's security incidents" },
  { label: 'Stop brute force', text: 'How do I mitigate brute force attacks?' },
  { label: 'SQL injection fix', text: 'How do I prevent SQL injection?' },
];

function formatMessage(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, i) => {
    const parts = line.split(/(\*\*.*?\*\*)/g).map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={j}>{part.slice(2, -2)}</strong>;
      }
      return part.split(/(`[^`]+`)/g).map((p, k) => {
        if (p.startsWith('`') && p.endsWith('`')) {
          return (
            <code key={k} className="chat-inline-code">
              {p.slice(1, -1)}
            </code>
          );
        }
        return p;
      });
    });
    return (
      <span key={i}>
        {parts}
        {i < lines.length - 1 && <br />}
      </span>
    );
  });
}

function TypingIndicator() {
  return (
    <div className="chat-bubble chat-bubble-ai">
      <div className="chat-typing-indicator">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

function ChatMessage({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div className={`chat-message-row ${isUser ? 'chat-message-row-user' : 'chat-message-row-ai'}`}>
      {!isUser && (
        <div className="chat-avatar chat-avatar-ai" aria-hidden="true">
          <Bot size={14} />
        </div>
      )}
      <div className={`chat-bubble ${isUser ? 'chat-bubble-user' : 'chat-bubble-ai'}`}>
        <div className="chat-bubble-content">{formatMessage(msg.content)}</div>
        <div className="chat-bubble-time">
          {!isUser && msg.provider ? `${msg.provider === 'gemini' ? 'Gemini AI' : 'Rule-based'} · ` : ''}
          {msg.time}
        </div>
      </div>
      {isUser && (
        <div className="chat-avatar chat-avatar-user" aria-hidden="true">
          <User size={14} />
        </div>
      )}
    </div>
  );
}

export default function AIChatbot({ summary }) {
  const [open, setOpen] = useState(false);
  const aiConfigured = Boolean(summary?.ai_configured);

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Ask about recorded 24-hour alerts, risk posture, suspicious IPs, or standard remediation steps.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasNewMessage, setHasNewMessage] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const riskLevel = summary?.summary?.risk_level || 'LOW';
  const riskColor =
    riskLevel === 'CRITICAL'
      ? 'var(--critical)'
      : riskLevel === 'HIGH'
      ? 'var(--high)'
      : riskLevel === 'MEDIUM'
      ? 'var(--medium)'
      : 'var(--low)';

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
      setHasNewMessage(false);
    }
  }, [open, messages]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const sendMessage = async (text) => {
    const msgText = (text || input).trim();
    if (!msgText || loading) return;

    const userMsg = {
      role: 'user',
      content: msgText,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const history = messages.slice(1).map((m) => ({ role: m.role, content: m.content }));
      const res = await chatApi.sendMessage(msgText, history);

      const aiMsg = {
        role: 'assistant',
        content: res.reply || 'Unable to generate a response.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        provider: res.provider || res.source || 'deterministic',
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (!open) setHasNewMessage(true);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err.message || 'Unable to reach the assistant endpoint. Please try again.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          provider: 'deterministic',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent?.isComposing) return;
      sendMessage();
    }
  };

  return (
    <>
      <button
        type="button"
        id="chatbot-toggle-btn"
        className={`chatbot-toggle ${open ? 'chatbot-toggle-open' : ''} ${hasNewMessage ? 'chatbot-toggle-pulse' : ''}`}
        onClick={() => setOpen((o) => !o)}
        title="Security Assistant"
        aria-label="Toggle Security Assistant"
        aria-expanded={open}
        aria-controls="chatbot-panel"
      >
        {open ? <X size={22} /> : <MessageCircle size={22} />}
        {hasNewMessage && !open && <span className="chatbot-badge" />}
      </button>

      <div className={`chatbot-panel ${open ? 'chatbot-panel-open' : ''}`} id="chatbot-panel">
        <div className="chatbot-header">
          <div className="chatbot-header-left">
            <div className="chatbot-header-icon">
              <Bot size={18} />
            </div>
            <div>
              <div className="chatbot-header-title">Security Assistant</div>
              <div className="chatbot-header-sub">
                {aiConfigured ? 'Gemini AI + live telemetry' : 'Deterministic rule mode'}
              </div>
            </div>
          </div>
          <div className="chatbot-header-right">
            <span className="chatbot-risk-badge" style={{ color: riskColor, borderColor: riskColor }}>
              <Shield size={10} /> {riskLevel}
            </span>
            <button type="button" className="chatbot-close-btn" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="chatbot-messages" id="chatbot-messages">
          {messages.map((msg, i) => (
            <ChatMessage key={i} msg={msg} />
          ))}
          {loading && <TypingIndicator />}
          <div ref={messagesEndRef} />
        </div>

        {messages.length <= 1 && !loading && (
          <div className="chatbot-suggestions">
            <div className="chatbot-suggestions-label">Quick queries</div>
            <div className="chatbot-suggestions-grid">
              {SUGGESTED_PROMPTS.map((p, i) => (
                <button
                  type="button"
                  key={i}
                  id={`chat-suggestion-${i}`}
                  className="chat-suggestion-chip"
                  onClick={() => sendMessage(p.text)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="chatbot-input-area">
          <textarea
            ref={inputRef}
            id="chatbot-input"
            className="chatbot-input"
            placeholder="Ask about alerts, risk posture, or remediation..."
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={loading}
          />
          <button
            type="button"
            id="chatbot-send-btn"
            className={`chatbot-send-btn ${loading || !input.trim() ? 'chatbot-send-btn-disabled' : ''}`}
            onClick={() => sendMessage()}
            disabled={loading || !input.trim()}
            aria-label="Send message"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </>
  );
}
