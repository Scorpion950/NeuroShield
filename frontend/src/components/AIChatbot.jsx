import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, X, Send, Plus, History, Maximize2, Minimize2, Minus, Settings2 } from 'lucide-react';
import { chatApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AIResponse from './common/AIResponse';
import toast from 'react-hot-toast';
import './assistant.css';

function MemoryPanel({ onClose }) {
  const [state, setState] = useState(null);
  const [content, setContent] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const refresh = () => chatApi.memory().then(setState);
  useEffect(() => { refresh().catch(e => setError(e.message)); }, []);
  const act = async fn => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); await refresh(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return <section className="assistant-memory" aria-label="Saved memory">
    <div className="assistant-section-heading"><h3>Memory</h3><button onClick={onClose} aria-label="Close memory"><X size={18} /></button></div>
    <p>Save only information you want used across chats. Deleting a conversation does not delete saved memories.</p>
    {error && <p role="alert" className="assistant-error">{error} <button onClick={() => act(refresh)}>Retry</button></p>}
    {state && <>
      <label className="assistant-memory-toggle"><input type="checkbox" checked={state.enabled} disabled={busy} onChange={e => {
        const enabled = e.target.checked;
        setState(previous => ({ ...previous, enabled }));
        act(async () => {
          try { await chatApi.enableMemory(enabled); }
          catch (error) { setState(previous => ({ ...previous, enabled: !enabled })); throw error; }
        });
      }} /> Enable memory</label>
      <p>{state.enabled ? 'Only entries you explicitly save here become memory.' : 'Memory is off. Saved entries are not used, and new entries cannot be saved.'}</p>
      <form onSubmit={e => { e.preventDefault(); act(async () => { await chatApi.saveMemory(content, editing); setContent(''); setEditing(null); }); }}>
        <label htmlFor="memory-content">{editing ? 'Edit approved memory' : 'New approved memory'}</label>
        <textarea id="memory-content" value={content} maxLength={500} rows={3} disabled={busy || !state.enabled} onChange={e => setContent(e.target.value)} placeholder="For example: Keep recommendations concise and include Node.js examples." />
        <p>No passwords, keys, tokens, raw logs, temporary scores, or unverified conclusions.</p>
        <button className="btn btn-primary" disabled={busy || !state.enabled || !content.trim()}>Approve and save memory</button>
        {editing && <button type="button" onClick={() => { setEditing(null); setContent(''); }}>Cancel edit</button>}
      </form>
      <ul className="assistant-memory-list">{state.memories.map(m => <li key={m.id}><p>{m.content}</p><div>
        <button disabled={busy || !state.enabled} onClick={() => { setEditing(m.id); setContent(m.content); }}>Edit</button>
        <button disabled={busy} onClick={() => act(async () => { await chatApi.deleteMemory(m.id); if (editing === m.id) { setEditing(null); setContent(''); } })}>Delete</button>
      </div></li>)}</ul>
      {!state.memories.length && <p>No saved memories.</p>}
      {!!state.memories.length && <button disabled={busy} onClick={() => { if (window.confirm('Delete all saved memories? Conversations will be kept.')) act(async () => { await chatApi.clearMemory(); setEditing(null); setContent(''); }); }}>Clear all memories</button>}
    </>}
  </section>;
}

export default function AIChatbot() {
  const { user } = useAuth();
  const location = useLocation();
  const storageKey = `ns_assistant_conversation_${user?.id || 'owner'}`;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [moreChats, setMoreChats] = useState(false);
  const [id, setId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [moreMessages, setMoreMessages] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [initialized, setInitialized] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const lock = useRef(false);
  const textarea = useRef(null);
  const panel = useRef(null);
  const launcher = useRef(null);
  const scroller = useRef(null);
  const request = useRef(null);
  const selectVersion = useRef(0);
  const prependScroll = useRef(false);

  const rememberId = value => { setId(value); try { value ? localStorage.setItem(storageKey, value) : localStorage.removeItem(storageKey); } catch { /* Database remains authoritative. */ } };
  const refreshList = async (append = false) => {
    const result = await chatApi.list(append ? conversations.length : 0);
    setConversations(prev => append ? [...prev, ...result.conversations.filter(c => !prev.some(p => p.id === c.id))] : result.conversations);
    setMoreChats(result.hasMore);
    return result.conversations;
  };
  const select = async value => {
    const version = ++selectVersion.current;
    setLoading(true); setError('');
    try {
      const result = await chatApi.get(value);
      if (version !== selectVersion.current) return;
      rememberId(value); setMessages(result.messages); setMoreMessages(result.hasMore);
      request.current = null; setInput(''); setHistoryOpen(false); setMemoryOpen(false);
    } catch (e) { setError(e.message); throw e; }
    finally { if (version === selectVersion.current) setLoading(false); }
  };
  useEffect(() => {
    if (!open || initialized) return;
    let alive = true;
    setLoading(true);
    (async () => {
      try {
        const list = await refreshList();
        if (!alive) return;
        let stored; try { stored = localStorage.getItem(storageKey); } catch { /* optional pointer */ }
        const chosen = stored || list[0]?.id;
        if (chosen) {
          try { await select(chosen); }
          catch (e) { if (e.status === 404) { rememberId(null); setError(''); } else throw e; }
        }
        setInitialized(true);
      } catch (e) { if (alive) setError(e.message); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [open, initialized, loadVersion]);

  useEffect(() => {
    const el = textarea.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(180, Math.max(64, el.scrollHeight))}px`; }
  }, [input, open, memoryOpen]);
  useEffect(() => {
    if (prependScroll.current) { prependScroll.current = false; return; }
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [messages.length, busy, open]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const originalOverflow = document.body.style.overflow;
    const mobile = window.matchMedia('(max-width: 600px)');
    const syncScroll = () => { document.body.style.overflow = mobile.matches ? 'hidden' : originalOverflow; };
    syncScroll(); mobile.addEventListener('change', syncScroll);
    panel.current?.focus();
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
      if (e.key !== 'Tab' || !window.matchMedia('(max-width: 600px)').matches) return;
      const focusable = [...panel.current.querySelectorAll('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]')].filter(el => el.getClientRects().length);
      const first = focusable[0], last = focusable.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    const viewport = window.visualViewport;
    const resize = () => {
      panel.current?.style.setProperty('--assistant-vh', `${viewport?.height || window.innerHeight}px`);
      panel.current?.style.setProperty('--assistant-top', `${viewport?.offsetTop || 0}px`);
    };
    resize(); viewport?.addEventListener('resize', resize); viewport?.addEventListener('scroll', resize);
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = originalOverflow; mobile.removeEventListener('change', syncScroll); document.removeEventListener('keydown', onKey); viewport?.removeEventListener('resize', resize); viewport?.removeEventListener('scroll', resize); (previous?.isConnected ? previous : launcher.current)?.focus(); };
  }, [open]);

  const newChat = () => { ++selectVersion.current; rememberId(null); setMessages([]); setMoreMessages(false); setInput(''); setError(''); request.current = null; setHistoryOpen(false); setMemoryOpen(false); textarea.current?.focus(); };
  const send = async retry => {
    if (lock.current || loading || !initialized) return;
    const text = retry?.content || input.trim();
    if (!text && !request.current) return;
    lock.current = true; setBusy(true); setError('');
    let currentId = id;
    const attempt = request.current || { requestId: retry?.request_id || crypto.randomUUID(), message: text,
      context: { page: location.pathname, alertId: new URLSearchParams(location.search).get('alertId') || undefined } };
    request.current = attempt;
    try {
      if (!currentId) { currentId = attempt.conversationId || crypto.randomUUID(); attempt.conversationId = currentId; await chatApi.create(currentId); rememberId(currentId); }
      if (!messages.some(m => m.request_id === attempt.requestId)) setMessages(prev => [...prev, { role: 'user', content: attempt.message, request_id: attempt.requestId, status: 'pending' }]);
      setInput('');
      const result = await chatApi.send(currentId, attempt);
      setMessages(prev => [...prev.map(m => m.request_id === attempt.requestId ? { ...m, status: 'complete' } : m), { role: 'assistant', content: result.reply, request_id: attempt.requestId, status: 'complete' }]);
      request.current = null;
      refreshList().catch(() => {});
    } catch (e) { setError(e.message); }
    finally { lock.current = false; setBusy(false); }
  };
  const lastUser = [...messages].reverse().find(m => m.role === 'user');
  const unanswered = lastUser && !messages.some(m => m.role === 'assistant' && m.request_id === lastUser.request_id);
  const manage = async fn => { try { await fn(); await refreshList(); } catch (e) { toast.error(e.message); } };

  return <>
    {!open && <button ref={launcher} className="assistant-launcher" onClick={() => setOpen(true)} aria-label="Open Security Assistant"><MessageCircle size={20} /><span>Security Assistant</span></button>}
    {open && <section ref={panel} tabIndex={-1} className={`assistant-workspace ${expanded ? 'is-expanded' : ''}`} role="dialog" aria-label="Security Assistant">
      <header className="assistant-header">
        <h2>Security Assistant</h2>
        <div className="assistant-header-actions">
          <button disabled={busy || loading || !initialized} onClick={newChat} title="New chat" aria-label="New chat"><Plus size={19} /></button>
          <button onClick={() => { setHistoryOpen(v => !v); setMemoryOpen(false); }} title="Conversation history" aria-label="Conversation history" aria-expanded={historyOpen}><History size={19} /></button>
          <button onClick={() => { setMemoryOpen(v => !v); setHistoryOpen(false); }} title="Memory settings" aria-label="Memory settings" aria-expanded={memoryOpen}><Settings2 size={19} /></button>
          <button className="assistant-expand" onClick={() => setExpanded(v => !v)} title={expanded ? 'Restore size' : 'Expand assistant'} aria-label={expanded ? 'Restore size' : 'Expand assistant'}>{expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>
          <button onClick={() => setOpen(false)} title="Minimize assistant" aria-label="Minimize assistant"><Minus size={18} /></button>
          <button onClick={() => setOpen(false)} title="Close assistant" aria-label="Close assistant"><X size={19} /></button>
        </div>
      </header>
      <div className="assistant-body">
        {historyOpen && <aside className="assistant-history" aria-label="Conversation history">
          <div className="assistant-section-heading"><h3>Conversations</h3><button onClick={() => setHistoryOpen(false)} aria-label="Close history"><X size={18} /></button></div>
          <button disabled={busy || loading} onClick={newChat}>New chat</button>
          {!conversations.length && <p>No conversations yet.</p>}
          {conversations.map(c => <div className={`assistant-history-item ${id === c.id ? 'is-selected' : ''}`} key={c.id}>
            <button className="assistant-conversation-title" disabled={busy || loading} onClick={() => select(c.id).catch(() => {})}>{c.title}</button>
            <div><button disabled={busy || loading} onClick={() => { const title = window.prompt('Conversation title', c.title); if (title?.trim()) manage(() => chatApi.rename(c.id, title.trim())); }}>Rename</button>
              <button disabled={busy || loading} onClick={() => { if (window.confirm('Delete this conversation? Saved memories will be kept.')) manage(async () => { await chatApi.remove(c.id); if (id === c.id) newChat(); }); }}>Delete</button></div>
          </div>)}
          {moreChats && <button onClick={() => refreshList(true).catch(e => setError(e.message))}>Load more conversations</button>}
        </aside>}
        {memoryOpen ? <MemoryPanel onClose={() => setMemoryOpen(false)} /> : <div className="assistant-conversation">
          <div className="assistant-messages" ref={scroller} aria-label="Messages" aria-busy={busy || loading}>
            {loading && <p role="status">Loading conversation…</p>}
            {moreMessages && <button disabled={loading} onClick={async () => { try { const data = await chatApi.get(id, messages[0].sequence); prependScroll.current = true; setMessages(prev => [...data.messages, ...prev]); setMoreMessages(data.hasMore); } catch (e) { setError(e.message); } }}>Load earlier messages</button>}
            {!messages.length && !loading && <div className="assistant-empty"><h3>Investigate with context</h3><p>Ask about recorded alerts, applications, incidents, or defensive next steps.</p><button onClick={() => setInput('Summarize the current security alerts and distinguish MiniBank simulations from other activity.')}>Review current alerts</button><p>To save a preference for future chats, open Memory settings.</p></div>}
            {messages.map(m => <article key={`${m.request_id}-${m.role}`} className={`assistant-message assistant-message-${m.role}`}>
              <div className="assistant-message-author">{m.role === 'user' ? 'You' : 'Security Assistant'}</div>
              {m.role === 'assistant' ? <AIResponse copy>{m.content}</AIResponse> : <div className="assistant-user-text">{m.content}</div>}
            </article>)}
            {busy && <p role="status" className="assistant-progress">Reviewing context and generating a response…</p>}
          </div>
          {(error || (unanswered && !busy)) && <div className="assistant-error" role="alert">{error || 'This message has no completed response yet.'}
            {(unanswered || request.current) && <button disabled={busy} onClick={() => send(lastUser)}>Retry response</button>}
            {!initialized && !loading && <button onClick={() => setLoadVersion(v => v + 1)}>Retry loading</button>}
          </div>}
          <form className="assistant-composer" onSubmit={e => { e.preventDefault(); send(); }}>
            <label className="sr-only" htmlFor="assistant-input">Message Security Assistant</label>
            <textarea ref={textarea} id="assistant-input" value={input} rows={2} maxLength={8000} placeholder="Ask a security question…" disabled={busy || loading || !initialized || Boolean(unanswered)} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            <button className="assistant-send" disabled={busy || loading || !initialized || Boolean(unanswered) || !input.trim()} aria-label="Send message"><Send size={18} /></button>
            <small>Enter to send · Shift + Enter for a new line. Review recommendations before acting.</small>
          </form>
        </div>}
      </div>
    </section>}
  </>;
}
