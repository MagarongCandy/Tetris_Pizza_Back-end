import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'Tetris Pizza',
  password: process.env.DB_PASSWORD || 'your_password',
  port: process.env.DB_PORT || 5432,
});

// Test the database connection when the module loads
let isConnectionTested = false;

export const testConnection = async () => {
  if (!isConnectionTested) {
    try {
      await pool.query('SELECT NOW()');
      console.log('✅ Connected to database successfully!');
    } catch (err) {
      console.error('❌ Error connecting to the database:', err);
      throw err;
    } finally {
      isConnectionTested = true;
    }
  }
};

// Get a connection from the pool
export const getConnection = async () => {
  const client = await pool.connect();
  return client;
};

// Execute a query
export const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    return res;
  } catch (error) {
    console.error('Error executing query:', { text, error });
    throw error;
  }
};

export default {
  query,
  getConnection,
  pool,
};
