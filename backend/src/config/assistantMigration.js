// Additive and idempotent; also runnable before deployment via npm run migrate:assistant.
async function migrateAssistant(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS assistant_settings (
      owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      memory_enabled BOOLEAN NOT NULL DEFAULT true
    );
    CREATE TABLE IF NOT EXISTS assistant_conversations (
      id UUID PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(100) NOT NULL DEFAULT 'New conversation',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      generation_token UUID,
      generation_until TIMESTAMPTZ,
      summary TEXT NOT NULL DEFAULT '',
      summary_through BIGINT NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS assistant_conversations_owner ON assistant_conversations(owner_id, updated_at DESC, id);
    CREATE TABLE IF NOT EXISTS assistant_messages (
      sequence BIGSERIAL PRIMARY KEY,
      conversation_id UUID NOT NULL REFERENCES assistant_conversations(id) ON DELETE CASCADE,
      request_id UUID NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL CHECK (length(content) <= 32000),
      status TEXT NOT NULL DEFAULT 'complete' CHECK (status IN ('pending', 'complete', 'failed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(conversation_id, request_id, role)
    );
    CREATE INDEX IF NOT EXISTS assistant_messages_order ON assistant_messages(conversation_id, sequence);
    CREATE TABLE IF NOT EXISTS assistant_memories (
      id UUID PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content VARCHAR(500) NOT NULL,
      normalized TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(owner_id, normalized)
    );
    CREATE INDEX IF NOT EXISTS assistant_memory_search ON assistant_memories USING gin(to_tsvector('simple', content));
    CREATE TABLE IF NOT EXISTS assistant_usage (
      owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
      attempts INTEGER NOT NULL DEFAULT 0
    );
  `);
}
module.exports = { migrateAssistant };
