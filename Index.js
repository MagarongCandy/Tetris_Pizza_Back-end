import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import database from "./services/database.js";
import bodyParser from "body-parser";
import swaggerUI from "swagger-ui-express";
import yaml from "yaml";
import fs from "fs";
import path from 'path';
import { fileURLToPath } from 'url';
import mainRouter from "./routes/All_route.js";

dotenv.config();
const app = express();
const port = process.env.PORT || 3000;

// Get the directory name in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// CORS configuration
app.use(cors());

// Load Swagger YAML file
const swaggerFilePath = path.join(__dirname, 'services', 'swagger.yaml');
try {
  const swaggerFile = fs.readFileSync(swaggerFilePath, 'utf8');
  const swaggerDoc = yaml.parse(swaggerFile);

  // Serve Swagger UI
  app.use('/api-docs', 
    swaggerUI.serve, 
    swaggerUI.setup(swaggerDoc, {
      explorer: true,
      customSiteTitle: 'Tetris Pizza API Documentation',
      customCss: '.swagger-ui .topbar { display: none }',
      customfavIcon: 'https://your-logo-url/favicon.ico', // Optional: Add your favicon
    })
  );
  
  console.log('Swagger UI is available at /api-docs');
} catch (error) {
  console.error('Failed to load Swagger documentation:', error);
}

// Body parser middleware
app.use(express.json());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Use main router
app.use(mainRouter);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send('Something broke!');
});

// Start the server
const server = app.listen(port, () => {
  console.log(`🚀 Server is running and listening on port ${port}`);
});

// Database connection check
database.connect((err, client, done) => {
  if (err) {
    console.error("❌ Connection to database failed!", err.stack);
  } else {
    console.log("✅ Connected to database successfully!");
    client.release();
  }
});
