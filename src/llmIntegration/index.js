import { router } from './llmIntegrationRoutes.js';

export function registerRoutes(app) {
  app.use('/api/llmIntegration', router);
}