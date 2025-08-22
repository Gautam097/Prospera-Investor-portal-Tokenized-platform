import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import { createStaking } from '../../models/stake.model.js';
import { generateUniqueStakeId } from '../../utils/otp.js'
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import { uploadFile, generatePresignedUrl, getObjectCdnUrl } from "../../services/aws/s3.js";
import { getGraphInformation } from '../../utils/stake.utils.js';

const publicDirectoryPath = path.join(process.cwd(), "public", "csv");
// console.log("publicDirectoryPath ===>", publicDirectoryPath);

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

        const stakeId = await generateUniqueStakeId();
        const currentValue = amountToStake;

        // Create staking
        const staking = await createStaking({
            userId,
            stakeId,
            assetName,
            currentValue,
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

// This is our Old Listing Function without Pagination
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

export async function listStakings(req, res) {
    try {
        let data = req.body;
        const { userId } = req.user;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        // Require limit and pageNo
        if (!data.limit || !data.pageNo) {
            return sendError(res, 'Required Fields', "limit and pageNo are required", 404);
        }

        // Pagination
        let pageSize = parseInt(data.limit) || 10;
        let pageNo = parseInt(data.pageNo) || 1;
        let sortByField = data.orderBy || "createdAt";
        let sortOrder = data.order === -1 ? "desc" : "asc";

        // Where clause (like $match)
        let whereClause = { userId };

        // Filtering by a specific fieldName & fieldValue (like $regex in Mongo)
        if (data.fieldName && data.fieldValue) {
            whereClause[data.fieldName] = {
                contains: data.fieldValue,
                mode: 'insensitive'
            };
        }

        // Searching multiple fields ($or in Mongo)
        if (data.search) {
            whereClause.OR = [
                { status: { contains: data.search.trim(), mode: 'insensitive' } },
                { assetName: { contains: data.search.trim(), mode: 'insensitive' } },
            ];
        }

        // Exact status filter
        if (data.status) {
            whereClause.status = data.status;
        }

        let count = await prisma.staking.count({
            where: whereClause
        });

        // AggregateList equivalent (findMany + orderBy + skip + take)
        let aggregateList = await prisma.staking.findMany({
            where: whereClause,
            orderBy: { [sortByField]: sortOrder },
            skip: (pageNo - 1) * pageSize,
            take: pageSize
        });

        if (!aggregateList.length) {
            return sendSuccess(res, { data: [], count: 0 }, "No staking records found");
        }

        return sendSuccess(res, { data: aggregateList, count }, "Staking records fetched successfully");

         // Return without extra "data" wrapper
        // return sendSuccess(res, ...aggregateList, "Staking records fetched successfully");

    } catch (error) {
        logger.error('listStakings error:', error);
        return sendError(res, error, 'Error fetching staking records');
    }
}

export async function getUserStakeDetails(req, res) {
    try {
        const { userId } = req.user;
        const { stakeId } = req.params;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!stakeId) {
            return sendError(res, null, 'Stake ID is required', 400);
        }

        // Fetch stake
        const stake = await prisma.staking.findFirst({
            where: {
                id: stakeId,
                userId: userId
            }
        });

        if (!stake) {
            return sendError(res, null, 'Stake not found', 404);
        }

        // --- 1. Earning Projection ---
        // const today = new Date();
        // const totalDuration = (stake.stakeEndDate - stake.stakeStartDate) / (1000 * 60 * 60 * 24); // days
        // const elapsedDuration = (today - stake.stakeStartDate) / (1000 * 60 * 60 * 24); // days

        // let interestAccrued = 0;
        // if (elapsedDuration > 0) {
        //     const ratio = Math.min(elapsedDuration / totalDuration, 1);
        //     interestAccrued = parseFloat((ratio * stake.estimatedInterests).toFixed(3));
        // }

        // //Calculate progress %
        // let currentProgress = 0;
        // if (stake.estimatedInterests > 0) {
        //     currentProgress = parseFloat(((interestAccrued / stake.estimatedInterests) * 100).toFixed(2));
        //     console.log("current Progress ===>>>", currentProgress);
        // }

        const earningProjection = {
            projectedInterest: stake.estimatedInterests,
            interestAccrued: stake.accruedInterest,
            nextPayoutDate: stake.stakeEndDate
        };

        // --- 2. Early Withdrawal Disclaimer ---
        const earlyWithdrawalDisclaimer = {
            penaltyFee: "2% of Staked Amount",
            forfeiture: "Any Interest earned will be voided",
            processingTime: "2-3 business days"
        };

        // --- 3. Penalty Calculator ---
        const earlyWithdrawalAmount = parseFloat(stake.amountToStake);
        const penalty = parseFloat((earlyWithdrawalAmount * 0.02).toFixed(3));
        const netWithdrawable = parseFloat((earlyWithdrawalAmount - penalty).toFixed(3));

        const penaltyCalculator = {
            earlyWithdrawalAmount,
            penalty,
            netWithdrawable
        };

        return sendSuccess(
            res,
            {
                stakeSummary: stake,
                earningProjection,
                earlyWithdrawalDisclaimer,
                penaltyCalculator
            },
            'Stake details fetched successfully'
        );

    } catch (error) {
        logger.error('getUserStakeDetails error:', error);
        return sendError(res, error, 'Error fetching stake details');
    }
}

export async function exportStakeData(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) {
            return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
        }

        // Fetch ACTIVE stakes for the user
        const stakes = await prisma.staking.findMany({
            where: { userId, status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
        });

        if (!stakes.length) {
            return sendError(res, new Error("No active stakes found for this user"), "Not Found", 404);
        }

        // Convert the stake data to CSV format
        const csvData = stakes.map((stake) => ({
            UserId: stake.userId,
            AssetName: stake.assetName,
            LockUpPeriod: stake.lockUpPeriod,
            AmountToStake: stake.amountToStake.toString(),
            RewardClaiming: stake.rewardClaiming,
            StakeStartDate: stake.stakeStartDate,
            StakeEndDate: stake.stakeEndDate,
            RedemptionDate: stake.redemptionDate || "",
            EstAPY: stake.estAPY.toString(),
            EstimatedInterests: stake.estimatedInterests.toString(),
            Status: stake.status,
            CreatedAt: stake.createdAt,
        }));

        const csv = new ObjectsToCsv(csvData);

        // Ensure folder exists
        if (!fs.existsSync(publicDirectoryPath)) {
            fs.mkdirSync(publicDirectoryPath, { recursive: true });
        }

        const fileName = `stakes_${userId}.csv`;
        const filePath = path.join(publicDirectoryPath, fileName);

        // Remove if exists
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        await csv.toDisk(filePath);

        // Upload CSV to S3
        const s3Key = await uploadFile(filePath, fileName, "stake_data");

        // Get permanent CDN URL (if using CloudFront/CDN)
        const cdnUrl = await getObjectCdnUrl(s3Key);

        // OR if you want temporary signed URL (expires in 1hr by default):
        // const cdnUrl = await generatePresignedUrl(s3Key);

        // Optionally delete local file after upload
        fs.unlinkSync(filePath);

        return sendSuccess(res, cdnUrl, "Stake data CSV uploaded successfully", 200);
    } catch (error) {
        console.error("Error exporting stake data:", error);
        logger.error("Export Stake data error:", error);
        return sendError(res, error, "Export Stake data Error");
    }
}


export async function proceedWithEarlyWithdrawal(req, res) {
    try {
        const { userId } = req.user;
        const { stakeId } = req.params; // /staking/:stakeId

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!stakeId) {
            return sendError(res, null, 'Stake ID is required', 400);
        }

        // 1. Find the stake
        const stake = await prisma.staking.findFirst({
            where: { id: stakeId, userId, status: "ACTIVE" }
        });

        if (!stake) {
            return sendError(res, null, 'Active stake not found', 404);
        }

        const now = new Date();

        // 2. Check if early or normal redemption
        const isEarlyWithdrawal = now < stake.stakeEndDate;

        let earlyWithdrawalAmount = parseFloat(stake.amountToStake);
        let penalty = 0;
        let netWithdrawable = 0;

        if (isEarlyWithdrawal) {
            // EARLY WITHDRAWAL
            penalty = parseFloat((earlyWithdrawalAmount * 0.02).toFixed(3));
            netWithdrawable = parseFloat((earlyWithdrawalAmount - penalty).toFixed(3));
        } else {
            // NORMAL REDEMPTION (end date reached)
            penalty = 0;
            // Full principal + estimated interest
            netWithdrawable = parseFloat((earlyWithdrawalAmount + parseFloat(stake.estimatedInterests)).toFixed(3));
        }

        // 3. Transaction: update Staking + TokenHoldings
        const result = await prisma.$transaction(async (tx) => {
            const updatedStake = await tx.staking.update({
                where: { id: stake.id },
                data: {
                    status: isEarlyWithdrawal ? "WITHDRAW" : "COMPLETED",
                    redemptionDate: now,
                    currentValue: netWithdrawable
                }
            });

            const updatedHoldings = await tx.tokenHoldings.update({
                where: { userId },
                data: {
                    liquidTokens: { increment: netWithdrawable },
                    stakedTokens: { decrement: earlyWithdrawalAmount }
                }
            });

            return { updatedStake, updatedHoldings };
        });

        // 4. Response
        return sendSuccess(
            res,
            {
                stakeSummary: result.updatedStake,
                withdrawalType: isEarlyWithdrawal ? "EARLY" : "COMPLETED",
                penaltyCalculator: {
                    earlyWithdrawalAmount,
                    penalty,
                    netWithdrawable
                },
                tokenHoldings: result.updatedHoldings
            },
            isEarlyWithdrawal
                ? "Early withdrawal processed successfully"
                : "Stake redeemed successfully"
        );

    } catch (error) {
        logger.error('proceedWithEarlyWithdrawal error:', error);
        return sendError(res, error, 'Error processing withdrawal');
    }
}

export async function stakeDashboardYield(req, res) {
    try {
        const { userId } = req.user;
        // 1. Active stakes
        const activeStakes = await prisma.staking.findMany({
            where: { userId, status: "ACTIVE" }
        });

        const activeCount = activeStakes.length;

        // 2. Average Annual Reward Rate (APY)
        const avgAPY =
            activeStakes.length > 0
                ? activeStakes.reduce((sum, s) => sum + Number(s.estAPY), 0) /
                activeStakes.length
                : 0;

        // 3. Current Annual Yield
        // Formula: (totalAccruedInterest / totalAmount) * 100 (annualized approx)
        const totalAccruedInterest = activeStakes.reduce(
            (sum, s) => sum + Number(s.accruedInterest),
            0
        );
        const totalStakedAmount = activeStakes.reduce(
            (sum, s) => sum + Number(s.amountToStake),
            0
        );
        const currentAnnualYield =
            totalStakedAmount > 0
                ? (totalAccruedInterest / totalStakedAmount) * 100
                : 0;

        // 4. Total Yield To Date (sum of accruedInterest)
        const totalYieldToDate = totalAccruedInterest;

        return sendSuccess(res, {
            activeStakes: activeCount,
            avgAnnualRewardRate: avgAPY.toFixed(2),
            currentAnnualYield: currentAnnualYield.toFixed(2),
            totalYieldToDate: totalYieldToDate.toFixed(2),
        }, "STAKE DASHBOARD SUCCESS", 200);

    } catch (error) {
        logger.error("stakeDashboardYield error:", error);
        return sendError(res, error, "Error fetching stake dashboard yield");
    }
}

export async function revenue(req, res) {
    try {
        let { userId } = req.user;
        let { filter, year, status } = req.query;  // since it's a GET API
        status = status || "ACTIVE";

        // restrict to logged-in user
        const searchData = {
            status,
            userId
        };

        const revenue = await getGraphInformation(filter, year, searchData);

        return sendSuccess(res, revenue, "GRAPH INFO SUCCESS", 200);

    } catch (error) {
        logger.error('revenue error:', error);
        return sendError(res, error, 'Error fetching revenue');
    }
};
