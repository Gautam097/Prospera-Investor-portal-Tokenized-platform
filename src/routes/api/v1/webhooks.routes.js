import express from 'express';

const router = express.Router();

import * as SumSubWebhooks from '../../../webhooks/sumsub/sumsub.webhook.js';

// SUMSUB ROUTES
router.route('/sumsub/kyb').post(SumSubWebhooks.sumsubKYBWebhook);
router.route('/sumsub/kyc').post(SumSubWebhooks.sumsubKYCWebhook);
router.route('/sumsub/redirect').get(SumSubWebhooks.sumSubRedirect);

export default router;
