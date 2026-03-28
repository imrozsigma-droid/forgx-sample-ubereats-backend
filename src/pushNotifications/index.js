import { router } from './pushNotificationsRoutes.js';

export function registerRoutes(app) {
  app.use('/api/pushNotifications', router);
}