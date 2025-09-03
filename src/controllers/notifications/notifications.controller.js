import prisma from '../../lib/prisma.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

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


