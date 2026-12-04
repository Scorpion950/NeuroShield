require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { getPool } = require('../src/config/database');
const { migrateAssistant } = require('../src/config/assistantMigration');
(async () => {
  const pool = getPool();
  try {
    await migrateAssistant(pool);
    console.log('Assistant tables and indexes ready.');
  } catch {
    console.error('Assistant migration failed. Verify database connectivity and schema permissions.');
    process.exitCode = 1;
  } finally { await pool.end(); }
})();
