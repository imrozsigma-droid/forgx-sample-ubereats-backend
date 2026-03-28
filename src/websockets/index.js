import { router } from './websocketsRoutes.js';

export function registerRoutes(app) {
  app.use('/api/websockets', router);
}