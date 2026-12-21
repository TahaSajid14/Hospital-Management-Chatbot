import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  RotateCcw,
  Send,
  Sparkles,
  User,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { api, getTodayISO } from '../api';
import TokenSlip from './TokenSlip';

const EMPTY_DRAFT = {
  fullName: null,
  fatherName: null,
  age: null,
  cnic: null,
  phoneNumber: null,
  departmentId: null,
  departmentName: null,
  appointmentDate: null,
  timeSlot: null,
  notes: null,
};

function createInitialMessages() {
  return [
    {
      role: 'assistant',
      content:
        'Assalam-o-Alaikum! I am the **HMC AI Token Assistant**.\n' +
        'Tell me which department or symptom you need help with, and I will collect your details (Name, Father\'s Name, Age, CNIC, Phone) and generate your hospital token with available timings.',
    },
  ];
}

// Safely renders **bold** and `code` tokens without dangerouslySetInnerHTML.
function FormattedText({ text }) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code
              key={idx}
              style={{
                background: 'rgba(15, 118, 110, 0.1)',
                padding: '1px 5px',
                borderRadius: 5,
                fontSize: '0.84em',
              }}
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

export default function ChatAssistant({ departments, groqConfigured, onSwitchToForm, onTokenCreated }) {
  const [messages, setMessages] = useState(createInitialMessages);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [readyToConfirm, setReadyToConfirm] = useState(false);
  const [suggestions, setSuggestions] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chatUnconfigured, setChatUnconfigured] = useState(false);
  const scrollRef = useRef(null);

  const aiWarning = !groqConfigured || chatUnconfigured;
  const activeSuggestions =
    suggestions ??
    departments.map((d) => ({
      label: d.name,
      value: `I need a token for ${d.name}`,
      kind: 'department',
    }));

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const draftFields = [
    { key: 'fullName', label: 'Full Name', value: draft.fullName },
    { key: 'fatherName', label: "Father's Name", value: draft.fatherName },
    { key: 'age', label: 'Age', value: draft.age ? `${draft.age} yrs` : null },
    { key: 'cnic', label: 'CNIC', value: draft.cnic },
    { key: 'phoneNumber', label: 'Phone', value: draft.phoneNumber },
    { key: 'departmentName', label: 'Department', value: draft.departmentName },
    { key: 'appointmentDate', label: 'Date', value: draft.appointmentDate },
    { key: 'timeSlot', label: 'Time Slot', value: draft.timeSlot },
  ];

  const completedCount = draftFields.filter((f) => Boolean(f.value)).length;
  const progressPct = Math.round((completedCount / draftFields.length) * 100);

  async function sendMessage(text) {
    const cleanText = text.trim();
    if (!cleanText || loading) return;

    setError('');
    setInput('');

    const nextMessages = [...messages, { role: 'user', content: cleanText }];
    setMessages(nextMessages);
    setLoading(true);

    try {
      const apiMessages = nextMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await api.sendChat(apiMessages, draft);

      if (res.isConfigured === false) {
        setChatUnconfigured(true);
      } else {
        setChatUnconfigured(false);
      }

      setDraft(res.draft || EMPTY_DRAFT);
      setReadyToConfirm(Boolean(res.readyToConfirm));
      setSuggestions(Array.isArray(res.suggestions) ? res.suggestions : []);

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          token: res.generatedToken || null,
        },
      ]);

      if (res.generatedToken && onTokenCreated) {
        onTokenCreated(res.generatedToken);
      }
    } catch (err) {
      setError(err.message || 'Could not reach the chatbot server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDirectConfirm() {
    if (!readyToConfirm || loading) return;
    setError('');
    setLoading(true);
    try {
      const token = await api.createToken({
        fullName: draft.fullName,
        fatherName: draft.fatherName,
        age: Number(draft.age),
        cnic: draft.cnic,
        phoneNumber: draft.phoneNumber,
        departmentId: Number(draft.departmentId),
        appointmentDate: draft.appointmentDate || getTodayISO(),
        timeSlot: draft.timeSlot,
        notes: draft.notes || 'Booked via AI Assistant',
        source: 'Chatbot',
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Your token **${token.tokenNumber}** is confirmed for **${token.departmentName}** (${token.roomNumber}) at **${token.timeSlot}** on **${token.appointmentDate}**.`,
          token,
        },
      ]);
      setDraft(EMPTY_DRAFT);
      setReadyToConfirm(false);
      setSuggestions([
        { label: 'Book Another Token', value: 'I want to book another token', kind: 'action' },
      ]);
      if (onTokenCreated) onTokenCreated(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setMessages(createInitialMessages());
    setDraft(EMPTY_DRAFT);
    setReadyToConfirm(false);
    setError('');
    setSuggestions(
      departments.map((d) => ({
        label: d.name,
        value: `I need a token for ${d.name}`,
        kind: 'department',
      }))
    );
  }

  return (
    <div className="chat-layout">
      <div className="card chat-card">
        <div className="chat-header">
          <div className="chat-header-info">
            <div className="bot-avatar">
              <Bot size={22} />
            </div>
            <div>
              <h2>HMC AI Token Assistant</h2>
              <p>Powered by Groq AI &bull; Real-time hospital timings</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: '1px solid rgba(255,255,255,0.28)' }}
            onClick={handleReset}
            title="Start new conversation"
          >
            <RotateCcw size={14} />
            New Chat
          </button>
        </div>

        {aiWarning && (
          <div className="alert alert-warning" style={{ margin: '12px 16px 0', borderRadius: 10 }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <strong>Groq API key not set yet.</strong> Add <code>GROQ_API_KEY</code> in your{' '}
              <code>.env</code> file to activate live AI responses.
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={onSwitchToForm}
                >
                  Use Quick Book Form
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="chat-messages">
          {messages.map((msg, idx) => (
            <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className={`msg-row ${msg.role}`}>
                <div className="msg-avatar">
                  {msg.role === 'assistant' ? <Sparkles size={15} /> : <User size={15} />}
                </div>
                <div className="msg-bubble">
                  <FormattedText text={msg.content} />
                </div>
              </div>
              {msg.token && (
                <div style={{ maxWidth: 520, marginLeft: 40 }}>
                  <TokenSlip token={msg.token} />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="msg-row assistant">
              <div className="msg-avatar">
                <Sparkles size={15} />
              </div>
              <div className="msg-bubble">
                <div className="typing-dots">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="alert alert-danger" style={{ alignSelf: 'stretch' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <div ref={scrollRef} />
        </div>

        {activeSuggestions.length > 0 && (
          <div className="chat-chips">
            {activeSuggestions.map((chip, idx) => (
              <button
                key={`${chip.label}-${idx}`}
                type="button"
                disabled={loading}
                className={`chip-btn ${chip.kind === 'action' ? 'action' : ''}`}
                onClick={() => sendMessage(chip.value)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <form
          className="chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
        >
          <input
            type="text"
            placeholder="Type your message (e.g., My name is Ali, father Muhammad, age 28...)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !input.trim()}>
            <Send size={16} />
            Send
          </button>
        </form>
      </div>

      <aside className="card draft-card no-print">
        <div className="draft-header">
          <h3>Token Details Progress</h3>
          <span className="badge badge-source">
            {completedCount}/{draftFields.length}
          </span>
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="draft-list">
          {draftFields.map((field) => {
            const done = Boolean(field.value);
            return (
              <div key={field.key} className={`draft-item ${done ? 'done' : ''}`}>
                <span className="draft-item-label">
                  {done ? (
                    <Check size={14} strokeWidth={3} />
                  ) : (
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: '50%',
                        border: '1.5px solid var(--border-strong)',
                        display: 'inline-block',
                      }}
                    />
                  )}
                  {field.label}
                </span>
                {done ? (
                  <span className="draft-item-value" title={String(field.value)}>
                    {field.value}
                  </span>
                ) : (
                  <span className="draft-item-empty">Pending</span>
                )}
              </div>
            );
          })}
        </div>

        {readyToConfirm && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 16 }}
            disabled={loading}
            onClick={handleDirectConfirm}
          >
            <Check size={16} />
            Generate Token Now
          </button>
        )}

        <p style={{ fontSize: '0.76rem', color: 'var(--text-soft)', marginTop: 14, lineHeight: 1.45 }}>
          Tip: You can share multiple details in one message, like &ldquo;Ali Khan, S/O Rashid, 25 years old, CNIC 17301-1234567-1, phone 0300-1234567&rdquo;.
        </p>
      </aside>
    </div>
  );
}
