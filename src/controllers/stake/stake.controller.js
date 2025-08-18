import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import { createStaking } from '../../models/stake.model.js';

export const createStakingForUser = async (req, res) => {
    try {
        const { userId } = req.user;
        const { assetName, lockUpPeriod, amountToStake, rewardClaiming, interestPeriod } = req.body;

        // Basic validation
        if (!assetName || !lockUpPeriod || !amountToStake || !interestPeriod) {
            return sendError(res, null, 'Missing required staking fields', 400);
        }

        // Calculate stake dates
        const stakeStartDate = new Date();
        const monthsToAdd = lockUpPeriod === 'THREE_MONTHS' ? 3 :
                            lockUpPeriod === 'SIX_MONTHS' ? 6 :
                            lockUpPeriod === 'TWELVE_MONTHS' ? 12 : 0;

        const stakeEndDate = new Date(stakeStartDate);
        stakeEndDate.setMonth(stakeEndDate.getMonth() + monthsToAdd);

        // APY and interest calculations (example fixed at 21.09%)
        const estAPY = 21.09;
        const estimatedInterests = (Number(amountToStake) * estAPY / 100).toFixed(3);

        // Check token holdings
        const tokenHoldings = await prisma.tokenHoldings.findUnique({ where: { userId } });
        if (!tokenHoldings) {
            return sendError(res, null, 'Token holdings not found for user', 400);
        }
        if (new Decimal(tokenHoldings.liquidTokens).lessThan(amountToStake)) {
            return sendError(res, null, 'Insufficient liquid tokens for staking', 400);
        }

        // Create staking
        const staking = await createStaking({
            userId,
            assetName,
            lockUpPeriod,
            amountToStake,
            rewardClaiming,
            stakeStartDate,
            stakeEndDate,
            interestPeriod,
            estAPY,
            estimatedInterests
        });

        // Update token holdings
        await prisma.tokenHoldings.update({
            where: { userId },
            data: {
                liquidTokens: new Decimal(tokenHoldings.liquidTokens).minus(amountToStake),
                stakedTokens: new Decimal(tokenHoldings.stakedTokens).plus(amountToStake)
            }
        });

        return sendSuccess(res, staking, 'Staking created successfully', 201);
    } catch (error) {
        logger.error('createStakingForUser error:', error);
        return sendError(res, error, 'Failed to create staking for user');
    }
};

export async function getUserStakings(req, res) {
    try {
        const { userId } = req.user;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        // Fetch all staking records for the user
        const stakings = await prisma.staking.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
        });

        if (!stakings.length) {
            return sendSuccess(res, [], 'No staking records found');
        }

        return sendSuccess(res, stakings, 'Staking records fetched successfully');
    } catch (error) {
        logger.error('getUserStakings error:', error);
        return sendError(res, error, 'Error fetching staking records');
    }
}

export async function getUserStakingsWithFilter(req, res) {
    try {
        const { userId } = req.user;
        const { status } = req.query; // get filter from query params

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        let whereClause = { userId };

        // Add filter only if status is passed
        if (status) {
            whereClause.status = status;
        }

        const stakings = await prisma.staking.findMany({
            where: whereClause,
            orderBy: { createdAt: 'desc' },
        });

        if (!stakings.length) {
            return sendSuccess(res, [], 'No staking records found');
        }

        return sendSuccess(res, stakings, 'Staking records fetched successfully');
    } catch (error) {
        logger.error('getUserStakings error:', error);
        return sendError(res, error, 'Error fetching staking records');
    }
}

export async function getUserStakeDetails(req, res) {
    try {
        const { userId } = req.user; 
        const { stakeId } = req.params; // URL param like /staking/:stakeId

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!stakeId) {
            return sendError(res, null, 'Stake ID is required', 400);
        }

        // Fetch the specific stake for the logged-in user
        const stake = await prisma.staking.findFirst({
            where: {
                id: stakeId,
                userId: userId
            }
        });

        if (!stake) {
            return sendError(res, null, 'Stake not found', 404);
        }

        return sendSuccess(res, stake, 'Stake details fetched successfully');
    } catch (error) {
        logger.error('getUserStakeDetails error:', error);
        return sendError(res, error, 'Error fetching stake details');
    }
}