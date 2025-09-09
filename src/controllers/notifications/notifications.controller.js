import prisma from '../../lib/prisma.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

/**
 * @swagger
 * /notification/add:
 *   post:
 *     summary: Create default notification settings
 *     description: Lazily creates notification settings for a user with default values ("on").
 *     tags:
 *       - notification
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notification settings created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Notification Data Created
 *                 data:
 *                   type: object
 *                   properties:
 *                     userId:
 *                       type: string
 *                       example: "cmer146vw0008bm0ain16nbef"
 *                     email:
 *                       type: string
 *                       example: "on"
 *                     phone:
 *                       type: string
 *                       example: "on"
 *                     push:
 *                       type: string
 *                       example: "on"
 *                     portfolioSummary:
 *                       type: string
 *                       example: "on"
 *                     marketPrice:
 *                       type: string
 *                       example: "on"
 *                     receiveInvestment:
 *                       type: string
 *                       example: "on"
 *                     receiveSecurity:
 *                       type: string
 *                       example: "on"
 *                     receiveTransaction:
 *                       type: string
 *                       example: "on"
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
// GET current settings
export const getNotificationSettings = async (req, res) => {
  try {
    const { userId } = req.user; // from auth middleware
    if (!userId) return sendError(res, 'Unauthorized', 'Unauthorized', 401);

    // lazy-create defaults
    const create = await prisma.notificationSetting.create({
      data: { 
        userId,
        email: "on",
        phone: "on",
        push: "on",
        portfolioSummary: "on",
        marketPrice: "on",
        receiveInvestment: "on",
        receiveSecurity: "on",
        receiveTransaction: "on", 
      },
    });
    
    return sendSuccess(res, create, 'Notification Data Created');
  } catch (err) {
    return sendError(res, err, 'Error fetching notification settings');
  }
};

/**
 * @swagger
 * /notification/list:
 *   get:
 *     summary: Get notification settings
 *     description: Fetches the notification settings for the authenticated user. If settings do not exist, default values are created automatically.
 *     tags:
 *       - notification
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notification settings fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Notification settings fetched
 *                 data:
 *                   type: object
 *                   properties:
 *                     userId:
 *                       type: string
 *                       example: "cmer146vw0008bm0ain16nbef"
 *                     email:
 *                       type: string
 *                       example: "on"
 *                     phone:
 *                       type: string
 *                       example: "on"
 *                     push:
 *                       type: string
 *                       example: "on"
 *                     portfolioSummary:
 *                       type: string
 *                       example: "on"
 *                     marketPrice:
 *                       type: string
 *                       example: "on"
 *                     receiveInvestment:
 *                       type: string
 *                       example: "on"
 *                     receiveSecurity:
 *                       type: string
 *                       example: "on"
 *                     receiveTransaction:
 *                       type: string
 *                       example: "on"
 *       401:
 *         description: Unauthorized – User not authenticated
 *       500:
 *         description: Internal server error
 */

// GET BY ID
export const getByIdNotification = async (req, res) => {
  try {
    const { userId } = req.user; // from auth middleware

    if (!userId) return sendError(res, 'Unauthorized', 'Unauthorized', 401);

    let setting = await prisma.notificationSetting.findUnique({ where: { userId } });
    if (!setting) {
      // lazy-create defaults
      setting = await prisma.notificationSetting.create({
        data: { 
          userId,
          email: "on",
          phone: "on",
          push: "on",
          portfolioSummary: "on",
          marketPrice: "on",
          receiveInvestment: "on",
          receiveSecurity: "on",
          receiveTransaction: "on", 
      },
      });
    }
    return sendSuccess(res, setting, 'Notification settings fetched');
  } catch (err) {
    return sendError(res, err, 'Error fetching notification settings');
  }
};


/**
 * @swagger
 * /notification/update:
 *   put:
 *     summary: Update notification settings
 *     description: Updates the notification settings for the authenticated user. All fields are required.
 *     tags:
 *       - notification
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: email
 *         required: true
 *         description: Enable or disable email notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "on"
 *       - in: query
 *         name: phone
 *         required: true
 *         description: Enable or disable phone (SMS) notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "off"
 *       - in: query
 *         name: push
 *         required: true
 *         description: Enable or disable push notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "on"
 *       - in: query
 *         name: portfolioSummary
 *         required: true
 *         description: Enable or disable portfolio summary notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "off"
 *       - in: query
 *         name: marketPrice
 *         required: true
 *         description: Enable or disable market price alerts
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "on"
 *       - in: query
 *         name: receiveInvestment
 *         required: true
 *         description: Enable or disable investment-related notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "off"
 *       - in: query
 *         name: receiveTransaction
 *         required: true
 *         description: Enable or disable transaction-related notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "on"
 *       - in: query
 *         name: receiveSecurity
 *         required: true
 *         description: Enable or disable security-related notifications
 *         schema:
 *           type: string
 *           enum: [on, off]
 *           example: "on"
 *     responses:
 *       200:
 *         description: Notification settings updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Notification settings updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     userId:
 *                       type: string
 *                       example: "cmer146vw0008bm0ain16nbef"
 *                     email:
 *                       type: string
 *                       example: "on"
 *                     phone:
 *                       type: string
 *                       example: "off"
 *                     push:
 *                       type: string
 *                       example: "on"
 *                     portfolioSummary:
 *                       type: string
 *                       example: "off"
 *                     marketPrice:
 *                       type: string
 *                       example: "on"
 *                     receiveInvestment:
 *                       type: string
 *                       example: "off"
 *                     receiveTransaction:
 *                       type: string
 *                       example: "on"
 *                     receiveSecurity:
 *                       type: string
 *                       example: "on"
 *       401:
 *         description: Unauthorized – user not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Unauthorized
 *       404:
 *         description: Required field missing
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Required field missing
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Something went wrong, please try again later
 */

// PUT update settings
export const updateNotificationSettings = async (req, res) => {
  try {
    const { userId } = req.user;
    if (!userId) {
      return sendError(res, "Unauthorized", "Unauthorized", 401);
    }

    let { email, phone, push, portfolioSummary, marketPrice, receiveInvestment, receiveTransaction, receiveSecurity } = req.query;

    if (email === undefined) {
      return sendError(res, "Required Field", "Email is missing", 404);
    }

    if (phone === undefined) {
      return sendError(res, "Required Field", "Phone is missing", 404);
    }

    if (push === undefined) {
      return sendError(res, "Required Field", "Push is missing", 404);
    }
    if (portfolioSummary === undefined) {
      return sendError(res, "Required Field", "PortfolioSummary is missing", 404);
    }
    if (marketPrice === undefined) {
      return sendError(res, "Required Field", "MarketPrice is missing", 404);
    }
    if (receiveInvestment === undefined) {
      return sendError(res, "Required Field", "ReceiveInvestment is missing", 404);
    }
    if (receiveTransaction === undefined) {
      return sendError(res, "Required Field", "ReceiveTransaction is missing", 404);
    }
    if (receiveSecurity === undefined) {
      return sendError(res, "Required Field", "ReceiveSecurity is missing", 404);
    }

    const updated = await prisma.notificationSetting.update({
      where: { userId },
      data: {
        email,
        phone,
        push,
        portfolioSummary,
        marketPrice,
        receiveInvestment,
        receiveTransaction,
        receiveSecurity,
      },
    });

    return res.json({
      success: true,
      message: "Notification settings updated successfully",
      data: updated,
    });
  } catch (err) {
    return sendError(res, "Error", err.message, 500);
  }
};


