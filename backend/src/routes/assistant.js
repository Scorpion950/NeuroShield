const express = require('express');
const { randomUUID } = require('crypto');
const { getPool } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { generateChatResponse } = require('../services/aiProcessor');
const { clean, validateMemory, summarizeOlder, getTelemetry } = require('../services/assistantContext');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const validateId = id => { if (!UUID.test(id || '')) throw fail(400, 'Invalid record identifier.'); };

function createAssistantRouter({ pool = getPool, authenticate = authMiddleware, generate = generateChatResponse } = {}) {
  const router = express.Router();
  router.use(authenticate);
  router.use((req, _res, next) => {
    if (Buffer.byteLength(JSON.stringify(req.body || {})) > 12000) return next(fail(413, 'Request is too large.'));
    next();
  });
  async function transaction(fn) {
    const db = await pool().connect();
    try {
      await db.query('BEGIN');
      const result = await fn(db);
      await db.query('COMMIT');
      return result;
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    finally { db.release(); }
  }
  async function settings(db, owner) {
    await db.query('INSERT INTO assistant_settings(owner_id) VALUES ($1) ON CONFLICT DO NOTHING', [owner]);
    return (await db.query('SELECT * FROM assistant_settings WHERE owner_id = $1 FOR UPDATE', [owner])).rows[0];
  }
  async function conversation(db, id, owner, lock = false) {
    validateId(id);
    const row = (await db.query(`SELECT * FROM assistant_conversations WHERE id = $1 AND owner_id = $2${lock ? ' FOR UPDATE' : ''}`, [id, owner])).rows[0];
    if (!row) throw fail(404, 'Conversation not found.');
    return row;
  }

  router.get('/conversations', wrap(async (req, res) => {
    const offset = Math.max(0, Math.min(100000, Number.parseInt(req.query.offset, 10) || 0));
    const { rows } = await pool().query('SELECT id, title, updated_at FROM assistant_conversations WHERE owner_id = $1 ORDER BY updated_at DESC, id LIMIT 50 OFFSET $2', [req.user.id, offset]);
    res.json({ conversations: rows, hasMore: rows.length === 50 });
  }));
  router.post('/conversations', wrap(async (req, res) => {
    validateId(req.body.id);
    const { rows } = await pool().query(`INSERT INTO assistant_conversations(id, owner_id) VALUES ($1, $2)
      ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id WHERE assistant_conversations.owner_id = EXCLUDED.owner_id RETURNING id, title`, [req.body.id, req.user.id]);
    if (!rows[0]) throw fail(409, 'Conversation identifier is unavailable.');
    res.status(201).json({ conversation: rows[0] });
  }));
  router.get('/conversations/:id', wrap(async (req, res) => {
    const item = await conversation(pool(), req.params.id, req.user.id);
    const before = /^\d{1,18}$/.test(req.query.before || '') ? req.query.before : '9223372036854775807';
    const { rows } = await pool().query(`SELECT sequence, request_id, role, content, status, created_at FROM assistant_messages
      WHERE conversation_id = $1 AND sequence < $2 ORDER BY sequence DESC LIMIT 60`, [item.id, before]);
    res.json({ conversation: { id: item.id, title: item.title }, messages: rows.reverse(), hasMore: rows.length === 60,
      generating: Boolean(item.generation_token && new Date(item.generation_until) > new Date()) });
  }));
  router.patch('/conversations/:id', wrap(async (req, res) => {
    validateId(req.params.id);
    if (typeof req.body.title !== 'string' || !req.body.title.trim() || req.body.title.length > 100) throw fail(400, 'Title must contain 1–100 characters.');
    const result = await pool().query('UPDATE assistant_conversations SET title = $1 WHERE id = $2 AND owner_id = $3', [req.body.title.trim(), req.params.id, req.user.id]);
    if (!result.rowCount) throw fail(404, 'Conversation not found.');
    res.json({ success: true });
  }));
  router.delete('/conversations/:id', wrap(async (req, res) => {
    validateId(req.params.id);
    const result = await pool().query('DELETE FROM assistant_conversations WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
    if (!result.rowCount) throw fail(404, 'Conversation not found.');
    res.json({ success: true });
  }));

  router.get('/memory', wrap(async (req, res) => {
    const state = await transaction(db => settings(db, req.user.id));
    const { rows } = await pool().query('SELECT id, content FROM assistant_memories WHERE owner_id = $1 ORDER BY updated_at DESC, id LIMIT 100', [req.user.id]);
    res.json({ enabled: state.memory_enabled, memories: rows });
  }));
  router.patch('/memory', wrap(async (req, res) => {
    if (typeof req.body.enabled !== 'boolean') throw fail(400, 'Enabled must be a boolean.');
    await transaction(async db => {
      await settings(db, req.user.id);
      await db.query('UPDATE assistant_settings SET memory_enabled = $1 WHERE owner_id = $2', [req.body.enabled, req.user.id]);
    });
    res.json({ success: true });
  }));
  async function saveMemory(req, res) {
    if (req.body.approved !== true) throw fail(400, 'Explicit owner approval is required.');
    const memory = validateMemory(req.body.content);
    if (req.params.id) validateId(req.params.id);
    const saved = await transaction(async db => {
      const state = await settings(db, req.user.id);
      if (!state.memory_enabled) throw fail(409, 'Enable memory before saving or editing.');
      if (req.params.id) {
        const result = await db.query(`UPDATE assistant_memories SET content = $1, normalized = $2, updated_at = now()
          WHERE id = $3 AND owner_id = $4 RETURNING id, content`, [memory.content, memory.normalized, req.params.id, req.user.id]);
        if (!result.rows[0]) throw fail(404, 'Memory not found.');
        return result.rows[0];
      }
      const existing = await db.query('SELECT id, content FROM assistant_memories WHERE owner_id = $1 AND normalized = $2', [req.user.id, memory.normalized]);
      if (existing.rows[0]) return existing.rows[0];
      const count = await db.query('SELECT count(*)::int AS count FROM assistant_memories WHERE owner_id = $1', [req.user.id]);
      if (count.rows[0].count >= 100) throw fail(409, 'Memory is full. Delete an entry before saving another.');
      return (await db.query('INSERT INTO assistant_memories(id, owner_id, content, normalized) VALUES ($1,$2,$3,$4) RETURNING id, content', [randomUUID(), req.user.id, memory.content, memory.normalized])).rows[0];
    });
    res.json({ memory: saved });
  }
  router.post('/memory', wrap(saveMemory));
  router.patch('/memory/:id', wrap(saveMemory));
  router.delete('/memory', wrap(async (req, res) => {
    if (req.body.confirm !== true) throw fail(400, 'Confirm clearing all saved memories.');
    await pool().query('DELETE FROM assistant_memories WHERE owner_id = $1', [req.user.id]);
    res.json({ success: true });
  }));
  router.delete('/memory/:id', wrap(async (req, res) => {
    validateId(req.params.id);
    const result = await pool().query('DELETE FROM assistant_memories WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
    if (!result.rowCount) throw fail(404, 'Memory not found.');
    res.json({ success: true });
  }));

  router.post('/conversations/:id/messages', wrap(async (req, res) => {
    const { message, requestId } = req.body;
    validateId(requestId);
    if (typeof message !== 'string' || !message.trim() || message.length > 8000) throw fail(400, 'Message must contain 1–8000 characters.');
    const owner = req.user.id;
    const token = randomUUID();
    const prepared = await transaction(async db => {
      await settings(db, owner); // Per-owner lock also protects the durable rate limit across Vercel instances.
      const item = await conversation(db, req.params.id, owner, true);
      const prior = (await db.query('SELECT * FROM assistant_messages WHERE conversation_id = $1 AND request_id = $2 ORDER BY sequence', [item.id, requestId])).rows;
      if (prior[0] && prior[0].content !== message.trim()) throw fail(409, 'This request identifier already belongs to another message.');
      const answer = prior.find(m => m.role === 'assistant');
      if (answer) return { cached: answer };
      if (item.generation_token && new Date(item.generation_until) > new Date()) throw fail(409, 'A response is still being generated. Retry shortly.');
      const latest = (await db.query('SELECT request_id, status FROM assistant_messages WHERE conversation_id = $1 AND role = \'user\' ORDER BY sequence DESC LIMIT 1', [item.id])).rows[0];
      if (latest && latest.status !== 'complete' && latest.request_id !== requestId) throw fail(409, 'Retry the unanswered message before sending another.');
      if (prior.length && latest?.request_id !== requestId) throw fail(409, 'Only the most recent unanswered message can be retried.');
      const usage = await db.query(`INSERT INTO assistant_usage(owner_id, attempts) VALUES ($1, 1)
        ON CONFLICT(owner_id) DO UPDATE SET
        attempts = CASE WHEN assistant_usage.window_start < now() - interval '1 minute' THEN 1 ELSE assistant_usage.attempts + 1 END,
        window_start = CASE WHEN assistant_usage.window_start < now() - interval '1 minute' THEN now() ELSE assistant_usage.window_start END
        RETURNING attempts`, [owner]);
      if (usage.rows[0].attempts > 8) throw fail(429, 'Too many assistant requests. Wait a minute and retry.');
      const userMessage = (await db.query(`INSERT INTO assistant_messages(conversation_id, request_id, role, content, status)
        VALUES ($1,$2,'user',$3,'pending') ON CONFLICT(conversation_id, request_id, role) DO UPDATE SET status = 'pending' RETURNING sequence`, [item.id, requestId, message.trim()])).rows[0];
      await db.query(`UPDATE assistant_conversations SET generation_token = $1, generation_until = now() + interval '45 seconds',
        updated_at = now(), title = CASE WHEN title = 'New conversation' THEN $2 ELSE title END WHERE id = $3`, [token, clean(message, 70).replace(/\s+/g, ' '), item.id]);
      const recent = (await db.query(`SELECT sequence, role, content FROM assistant_messages WHERE conversation_id = $1 AND sequence < $2
        AND status = 'complete' ORDER BY sequence DESC LIMIT 16`, [item.id, userMessage.sequence])).rows.reverse();
      const boundary = recent[0]?.sequence || userMessage.sequence;
      const older = (await db.query(`SELECT sequence, role, content FROM assistant_messages WHERE conversation_id = $1
        AND sequence > $2 AND sequence < $3 AND status = 'complete' ORDER BY sequence LIMIT 100`, [item.id, item.summary_through, boundary])).rows;
      const summary = summarizeOlder(item.summary, older);
      if (older.length) await db.query('UPDATE assistant_conversations SET summary = $1, summary_through = $2 WHERE id = $3', [summary, older.at(-1).sequence, item.id]);
      return { history: recent, summary };
    });
    if (prepared.cached) return res.json({ reply: prepared.cached.content, requestId });
    try {
      const context = req.body.context && typeof req.body.context === 'object' ? req.body.context : {};
      if (typeof context.alertId !== 'string' || context.alertId.length > 100) delete context.alertId;
      const telemetry = await getTelemetry(pool(), context);
      // Read enabled state at retrieval time; the model has no write path to memory.
      const memories = (await pool().query(`SELECT m.content FROM assistant_memories m
        JOIN assistant_settings s ON s.owner_id = m.owner_id AND s.memory_enabled = true
        WHERE m.owner_id = $1 ORDER BY ts_rank(to_tsvector('simple', m.content), plainto_tsquery('simple', $2)) DESC,
        m.updated_at DESC, m.id LIMIT 8`, [owner, message.slice(0, 1000)])).rows;
      const result = await generate({ ...prepared, message, memories, telemetry });
      await transaction(async db => {
        const item = await conversation(db, req.params.id, owner, true);
        if (item.generation_token !== token) throw fail(409, 'This response was superseded. Reload the conversation.');
        await db.query(`INSERT INTO assistant_messages(conversation_id, request_id, role, content) VALUES ($1,$2,'assistant',$3)
          ON CONFLICT(conversation_id, request_id, role) DO NOTHING`, [item.id, requestId, result.reply]);
        await db.query(`UPDATE assistant_messages SET status = 'complete' WHERE conversation_id = $1 AND request_id = $2 AND role = 'user'`, [item.id, requestId]);
        await db.query('UPDATE assistant_conversations SET generation_token = NULL, generation_until = NULL, updated_at = now() WHERE id = $1', [item.id]);
      });
      res.json({ reply: result.reply, requestId });
    } catch (error) {
      await transaction(async db => {
        const cleared = await db.query(`UPDATE assistant_conversations SET generation_token = NULL, generation_until = NULL
          WHERE id = $1 AND owner_id = $2 AND generation_token = $3 RETURNING id`, [req.params.id, owner, token]);
        if (cleared.rowCount) await db.query(`UPDATE assistant_messages SET status = 'failed' WHERE conversation_id = $1 AND request_id = $2 AND role = 'user'`, [req.params.id, requestId]);
      });
      throw error;
    }
  }));
  router.use((error, _req, res, _next) => {
    const status = error.code === '23505' ? 409 : error.status || 500;
    if (status === 429) res.set('Retry-After', '60');
    res.status(status).json({ success: false, message: error.code === '23505' ? 'That memory already exists.' : status < 500 || status === 503 ? error.message : 'Assistant storage is unavailable. Please retry.' });
  });
  return router;
}
module.exports = createAssistantRouter();
module.exports.createAssistantRouter = createAssistantRouter;
