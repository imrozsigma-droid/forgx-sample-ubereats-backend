import { router } from './stripeBillingRoutes.js';

export function registerRoutes(app) {
  app.use('/api/stripeBilling', router);
}