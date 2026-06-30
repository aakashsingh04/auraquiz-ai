import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import apiRouter from './src/routes/api.js';
import { getDb } from './src/db.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Enable Cross-Origin Resource Sharing
app.use(cors());

// Parse JSON request bodies
app.use(express.json());

// Serve static frontend assets from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Mount the API routes
app.use('/api', apiRouter);

// Initialize database and start the Express server
async function startServer() {
  try {
    console.log('Initializing SQLite Database...');
    await getDb();
    console.log('Database initialized successfully.');

    app.listen(PORT, () => {
      console.log(`==================================================`);
      console.log(`🚀 Quiz Builder Server is running!`);
      console.log(`👉 URL: http://localhost:${PORT}`);
      console.log(`==================================================`);
    });
  } catch (error) {
    console.error('Fatal error during startup:', error);
    process.exit(1);
  }
}

startServer();
