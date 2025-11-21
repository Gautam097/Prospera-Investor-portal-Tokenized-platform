import express from 'express';

const router = express.Router();

import * as SumSubWebhooks from '../../../webhooks/sumsub/sumsub.webhook.js';
import * as FireblockWebhooks from '../../../webhooks/fireblock/fireblock.webhook.js';

// SUMSUB ROUTES
router.route('/sumsub/kyb').post(SumSubWebhooks.sumsubKYBWebhook);
router.route('/sumsub/kyc').post(SumSubWebhooks.sumsubKYCWebhook);
router.route('/sumsub/redirect').get(SumSubWebhooks.sumSubRedirect);

// FIREBLOCK ROUTES
router.route('/fireblock/mint').post(FireblockWebhooks.createMintingRequest);
router.route('/fireblock/burn').post(FireblockWebhooks.createBurningRequest);
router.route('/fireblock/callback').post(FireblockWebhooks.fireblockTranscationWebhook);
router.route('/createSwapRequest').post(FireblockWebhooks.createSwapRequest);

export default router;
