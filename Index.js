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
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://your-production-domain.com' // Add your production domain here
];

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  exposedHeaders: ['Content-Length', 'Authorization'],
  credentials: true,
  maxAge: 86400, // 24 hours
  preflightContinue: false,
  optionsSuccessStatus: 204
};

// Apply CORS middleware first
app.use(cors(corsOptions));

// Handle preflight requests
app.options('*', cors(corsOptions));

app.use('/uploads', express.static('uploads'));

// Body parser configuration - should come after CORS
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Add middleware to handle JSON parsing errors
const handleJsonErrors = (err, req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  next();
};

app.use(handleJsonErrors);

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

// Use main router
app.use(mainRouter);

// 404 handler
app.use((req, res, next) => {
  res.status(404).json({
    status: 'error',
    message: 'Not Found',
    path: req.path
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  // Handle JWT errors
  if (err.name === 'UnauthorizedError') {
    return res.status(401).json({
      status: 'error',
      message: 'Invalid or expired token',
    });
  }

  // Handle validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      status: 'error',
      message: 'Validation Error',
      errors: err.errors
    });
  }

  // Handle other errors
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    status: 'error',
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Start the server
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Server is running on http://localhost:${port}`);
  console.log(`📚 API Documentation available at http://localhost:${port}/api-docs`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! 💥 Shutting down...');
  console.error(err);
  server.close(() => {
    process.exit(1);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! 💥 Shutting down...');
  console.error(err);
  server.close(() => {
    process.exit(1);
  });
});

// Database connection check
database.connect((err, client, done) => {
  if (err) {
    console.error("❌ Connection to database failed!", err.stack);
    process.exit(1);
  } else {
    console.log("✅ Connected to database successfully!");
    client.release();
  }
});

// Handle SIGTERM
process.on('SIGTERM', () => {
  console.log('👋 SIGTERM RECEIVED. Shutting down gracefully');
  server.close(() => {
    console.log('💥 Process terminated!');
  });
});
