import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load the YAML file
const swaggerDocument = YAML.parse(
  fs.readFileSync(join(__dirname, '../services/swagger.yaml'), 'utf8')
);

const options = {
  definition: swaggerDocument,
  apis: ['./routes/*.js'],
};

const specs = swaggerJsdoc(options);

export default (app) => {
  // Serve Swagger UI
  app.use('/api-docs', 
    swaggerUi.serve, 
    swaggerUi.setup(specs, {
      explorer: true,
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'Tetris Pizza API Documentation',
    })
  );

  console.log('Swagger UI is available at /api-docs');
};
