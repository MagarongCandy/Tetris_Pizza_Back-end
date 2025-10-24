import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pg from 'pg';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const { Pool } = pg;

async function runMigration() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Read the migration file
    const migrationSql = await readFile(
      join(__dirname, 'migrations', '20231023_update_options_table.sql'), 
      'utf8'
    );
    
    // Split the SQL into individual statements and execute them
    const statements = migrationSql
      .split(';')
      .map(statement => statement.trim())
      .filter(statement => statement.length > 0);

    for (const statement of statements) {
      try {
        console.log('Executing:', statement.substring(0, 100) + '...');
        await client.query(statement);
      } catch (error) {
        console.error('Error executing statement:', error.message);
        throw error;
      }
    }
    
    await client.query('COMMIT');
    console.log('Migration completed successfully!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration().catch(console.error);
