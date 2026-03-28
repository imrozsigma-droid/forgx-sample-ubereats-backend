import { router } from './recommendationsRoutes.js';

export function registerRoutes(app) {
  app.use('/api/recommendations', router);
}