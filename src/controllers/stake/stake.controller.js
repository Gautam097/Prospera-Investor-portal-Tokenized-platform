import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import { createStaking } from '../../models/stake.model.js';
import { generateUniqueStakeId } from '../../utils/otp.js'
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import PDFDocument from 'pdfkit';
import { uploadFile, generatePresignedUrl, getObjectCdnUrl } from "../../services/aws/s3.js";
import { getGraphInformation } from '../../utils/stake.utils.js';
import speakeasy from 'speakeasy';
import { generateOTP, sendOTPByEmail } from '../../utils/otp.js';
import { convertUTCToTimezone, getTimezone } from '../../utils/index.js';
import { getUserLatestSession } from '../../models/user.models.js';
import env from '../../config/env.js';
import dayjs from "dayjs";
import isSameOrAfter from "dayjs/plugin/isSameOrAfter.js";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore.js";
import { getProsperaToken, getTokenNetwork, getUserWallet } from '../../models/wallet.models.js';

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);


const publicDirectoryPath = path.join(process.cwd(), "public", "csv");
// console.log("publicDirectoryPath ===>", publicDirectoryPath);

/**
 * @swagger
 * /stake/create:
 *   post:
 *     summary: Create a new staking for the authenticated user
 *     description: Allows an authenticated user to stake their tokens using an active staking option. Tokens are deducted from liquid balance and added to staked balance.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - stakeOptionId
 *               - amountToStake
 *             properties:
 *               stakeOptionId:
 *                 type: string
 *                 description: The ID of the staking option (from stakingConfig)
 *                 example: "cfg_12345"
 *               amountToStake:
 *                 type: number
 *                 format: float
 *                 description: Amount of tokens to stake
 *                 example: 1000
 *               rewardClaiming:
 *                 type: string
 *                 description: Reward claiming preference (optional)
 *                 example: "DIRECTLY_TO_ACCOUNT or MANUAL"
 *     responses:
 *       201:
 *         description: Staking created successfully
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
 *                   example: "Staking created successfully"
 *                 data:
 *                   type: object
 *                   properties:
 *                     stakeId:
 *                       type: string
 *                       example: "stake_abc123"
 *                     userId:
 *                       type: string
 *                       example: "user_12345"
 *                     assetName:
 *                       type: string
 *                       example: "PUSD"
 *                     amountToStake:
 *                       type: number
 *                       example: 1000
 *                     stakeStartDate:
 *                       type: string
 *                       format: date-time
 *                       example: "2025-08-29T12:00:00.000Z"
 *                     stakeEndDate:
 *                       type: string
 *                       format: date-time
 *                       example: "2026-02-28T12:00:00.000Z"
 *                     estAPY:
 *                       type: number
 *                       example: 12.5
 *                     estimatedInterests:
 *                       type: number
 *                       example: 125
 *       400:
 *         description: Bad Request - Missing/invalid fields or insufficient tokens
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
 *                   example: "Insufficient liquid tokens for staking"
 *                 error:
 *                   type: string
 *                   example: null
 *       401:
 *         description: Unauthorized - invalid or missing token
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
 *                 error:
 *                   type: string
 *                   example: Unauthorized
 *       500:
 *         description: Failed to create staking due to internal server error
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
 *                   example: "Failed to create staking for user"
 *                 error:
 *                   type: string
 *                   example: "Detailed error message"
 */
export const createStakingForUser = async (req, res) => {
    try {
        const { userId } = req.user;
        const { stakeOptionId, amountToStake, rewardClaiming } = req.body;

        // Basic validation
        if (!stakeOptionId || !amountToStake) {
            return sendError(res, null, "Missing required staking fields", 400);
        }

        // Fetch staking config
        const config = await prisma.stakingConfig.findUnique({
            where: { id: stakeOptionId },
        });

        if (!config || config.status !== "ACTIVE") {
            return sendError(res, null, "Invalid or inactive staking config", 400);
        }

        if (new Decimal(amountToStake).lessThan(config.minAmount)) {
            return sendError(
                res,
                null,
                `Minimum staking amount is ${config.minAmount}`,
                400
            );
        }

        // Calculate stake dates
        const stakeStartDate = new Date();
        const stakeEndDate = new Date(stakeStartDate);

        switch (config.name.toLowerCase()) {
            case "day":
            case "days":
                stakeEndDate.setDate(stakeEndDate.getDate() + Number(config.lockPeriod));
                break;

            case "month":
            case "months":
                stakeEndDate.setMonth(stakeEndDate.getMonth() + Number(config.lockPeriod));
                break;

            case "year":
            case "years":
                stakeEndDate.setFullYear(stakeEndDate.getFullYear() + Number(config.lockPeriod));
                break;

            default:
                throw new Error("Invalid staking period type in config.name");
        }

        // estAPY comes from config
        const estAPY = config.apr;

        // Calculate estimated interests
        let durationInYears;

        switch (config.name.toLowerCase()) {
            case "day":
            case "days":
                durationInYears = new Decimal(config.lockPeriod).div(365);
                break;

            case "month":
            case "months":
                durationInYears = new Decimal(config.lockPeriod).div(12);
                break;

            case "year":
            case "years":
                durationInYears = new Decimal(config.lockPeriod);
                break;

            default:
                throw new Error("Invalid staking period type in config.name");
        }

        const estimatedInterests = new Decimal(amountToStake)
            .times(estAPY)
            .div(100)
            .times(durationInYears)
            .toFixed(3);

        // Check token holdings
        const tokenHoldings = await prisma.tokenHoldings.findUnique({ where: { userId } });
        if (!tokenHoldings) {
            return sendError(res, "Token holdings not found for user", null, 400);
        }

        if (new Decimal(tokenHoldings.liquidTokens).lessThan(amountToStake)) {
            return sendError(res, "Insufficient liquid tokens for staking", null, 400);
        }

        const stakeId = await generateUniqueStakeId();
        const currentValue = amountToStake;

        // 🔹 Fetch PUSD token & network
        const { token, network } = await getProsperaToken();
        const tokenNetwork = await getTokenNetwork(token.id, network.id);
        const userWallet = await getUserWallet(userId, tokenNetwork.id);

        if (!userWallet) {
            throw new Error("User PUSD wallet not found");
        }

        // Create staking entry in DB
        const staking = await prisma.$transaction(async (tx) => {
            // Create staking entry
            const newStake = await createStaking({
                userId,
                stakeId,
                assetName: env.PROSPERA_TOKEN_CODE,
                currentValue,
                interestPeriod: config.name,
                totalInterestPeriod: config.lockPeriod,
                interestPayoutPeriod: config.interestPayoutPeriod,
                earlywithdrawAllowed: config.earlywithdrawAllowed,
                withdrawalThresholdType: config.withdrawalTimeThreshold,
                withdrawalTimeThreshold: config.thresholdType,
                withdrawalPenaltyPerc: config.withdrawalPenaltyPercentage || 0,
                amountToStake,
                rewardClaiming,
                stakeStartDate,
                stakeEndDate,
                estAPY,
                estimatedInterests,
            });

            // Update token holdings
            await tx.tokenHoldings.update({
                where: { userId },
                data: {
                    liquidTokens: new Decimal(tokenHoldings.liquidTokens).minus(amountToStake),
                    stakedTokens: new Decimal(tokenHoldings.stakedTokens).plus(amountToStake),
                },
            });

            // 🔹 Update wallet balance (subtract staked amount)
            const newBalance = new Decimal(userWallet.amount).sub(new Decimal(amountToStake));
            await tx.wallet.update({
                where: { id: userWallet.id },
                data: { amount: newBalance.toFixed() },
            });

            return newStake;
        });

        return sendSuccess(res, staking, 'Staking created successfully', 201);

    } catch (error) {
        console.error('createStakingForUser error:', error);
        return sendError(res, error, 'Failed to create staking for user');
    }
};

export const simulateStakingForUser = async (req, res) => {
    try {
        const { userId } = req.user;
        const { assetName, lockUpPeriod, amountToStake, rewardClaiming, interestPeriod } = req.body;

        // Basic validation
        if (!assetName || !lockUpPeriod || !amountToStake || !interestPeriod) {
            return sendError(res, 'Missing required staking fields', null, 400);
        }

        // Fetch user's token holdings
        const tokenHoldings = await prisma.tokenHoldings.findUnique({ where: { userId } });
        if (!tokenHoldings) {
            return sendError(res, 'Token holdings not found for user', null, 400);
        }

        if (new Decimal(tokenHoldings.liquidTokens).lessThan(amountToStake)) {
            return sendError(res, 'Insufficient liquid tokens for staking', null, 400);
        }

        // Determine months and estAPY based on lockUpPeriod
        const monthsToAdd = lockUpPeriod === 'THREE_MONTHS' ? 3 :
            lockUpPeriod === 'SIX_MONTHS' ? 6 :
                lockUpPeriod === 'TWELVE_MONTHS' ? 12 : 0;

        const stakeStartDate = new Date();
        const stakeEndDate = new Date(stakeStartDate);
        stakeEndDate.setMonth(stakeEndDate.getMonth() + monthsToAdd);

        // Assign different estAPY values based on lockUpPeriod
        let estAPY;
        if (lockUpPeriod === 'THREE_MONTHS') {
            estAPY = 18.50; // Example value from other app or reference
        } else if (lockUpPeriod === 'SIX_MONTHS') {
            estAPY = 22.75; // Example value from another source
        } else if (lockUpPeriod === 'TWELVE_MONTHS') {
            estAPY = 25.00; // Example reference value
        } else {
            return sendError(res, null, 'Invalid lockUpPeriod', 400);
        }

        // Calculate estimated interests
        const estimatedInterests = new Decimal(amountToStake)
            .times(estAPY)
            .div(100)
            .toFixed(3);

        // Prepare simulation result
        const simulationResult = {
            assetName,
            lockUpPeriod,
            amountToStake,
            rewardClaiming,
            interestPeriod,
            estAPY,
            estimatedInterests,
            stakeStartDate: stakeStartDate.toISOString(),
            stakeEndDate: stakeEndDate.toISOString(),
            availableLiquidTokens: tokenHoldings.liquidTokens.toString()
        };

        return sendSuccess(res, simulationResult, 'Stake simulation completed successfully', 200);

    } catch (error) {
        console.error('simulateStakingForUser error:', error);
        return sendError(res, error, 'Failed to simulate staking');
    }
};

/**
 * @swagger
 * /stake/list:
 *   post:
 *     summary: List stakings for the authenticated user
 *     description: Fetches paginated staking records for the logged-in user with filtering, sorting, and search options.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - limit
 *               - pageNo
 *             properties:
 *               limit:
 *                 type: integer
 *                 description: Number of records per page
 *                 example: 10
 *               pageNo:
 *                 type: integer
 *                 description: Current page number
 *                 example: 1
 *               orderBy:
 *                 type: string
 *                 description: Field to sort by
 *                 example: "createdAt"
 *               order:
 *                 type: integer
 *                 description: Sort order (1 for ascending, -1 for descending)
 *                 example: -1
 *               fieldName:
 *                 type: string
 *                 description: Field name to apply filter on
 *                 example: "assetName"
 *               fieldValue:
 *                 type: string
 *                 description: Field value to filter records by
 *                 example: "WIWI"
 *               status:
 *                 type: string
 *                 description: Filter by staking status
 *                 example: "ACTIVE"
 *               search:
 *                 type: string
 *                 description: Search term to match across multiple fields (status, assetName)
 *                 example: "WIWI"
 *     responses:
 *       200:
 *         description: Staking records fetched successfully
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
 *                   example: "Staking records fetched successfully"
 *                 data:
 *                   type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           stakeId:
 *                             type: string
 *                             example: "stake_abc123"
 *                           assetName:
 *                             type: string
 *                             example: "WIWI"
 *                           amountToStake:
 *                             type: number
 *                             example: 1000
 *                           lockUpPeriod:
 *                             type: string
 *                             example: "SIX_MONTHS"
 *                           status:
 *                             type: string
 *                             example: "ACTIVE"
 *                           stakeStartDate:
 *                             type: string
 *                             format: date-time
 *                             example: "2025-08-29T12:00:00.000Z"
 *                           stakeEndDate:
 *                             type: string
 *                             format: date-time
 *                             example: "2026-02-28T12:00:00.000Z"
 *                     count:
 *                       type: integer
 *                       example: 25
 *       401:
 *         description: Unauthorized, invalid or missing token
 *       404:
 *         description: Required fields (limit, pageNo) missing
 *       500:
 *         description: Error fetching staking records
 */

export async function listStakings(req, res) {
    try {
        const { userId } = req.user;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        // Extract from req.query (all optional)
        const {
            limit = 10,
            pageNo = 1,
            orderBy = "createdAt",
            order = "desc",   // latest first
            status = null
        } = req.query;

        // Pagination
        const pageSize = parseInt(limit);
        const page = parseInt(pageNo);

        // Sorting (default: latest first)
        const sortOrder = (order === "-1" || order === "desc") ? "desc" : "asc";

        // Base where clause
        let whereClause = { userId };

        // Optional status filter
        if (status && ['ACTIVE', 'COMPLETED', 'CANCELLED', 'WITHDRAW'].includes(status)) {
            whereClause.status = status;
        }

        // Count total records
        const count = await prisma.staking.count({
            where: whereClause
        });

        // Fetch paginated list
        const stakingList = await prisma.staking.findMany({
            where: whereClause,
            orderBy: { [orderBy]: sortOrder },  // createdAt desc by default
            skip: (page - 1) * pageSize,
            take: pageSize
        });

        return sendSuccess(
            res,
            { stakingList, count },
            stakingList.length ? "Staking records fetched successfully" : "No staking records found"
        );

    } catch (error) {
        logger.error('listStakings error:', error);
        return sendError(res, error, 'Error fetching staking records');
    }
}

/**
 * @swagger
 * /stake/{stakeId}:
 *   get:
 *     summary: Get details of a specific staking
 *     description: Fetches staking details for the authenticated user including summary, earning projection, early withdrawal disclaimer, and penalty calculator.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: stakeId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The unique ID of the staking record
 *         example: "stake_abc123"
 *     responses:
 *       200:
 *         description: Stake details fetched successfully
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
 *                   example: "Stake details fetched successfully"
 *                 data:
 *                   type: object
 *                   properties:
 *                     stakeSummary:
 *                       type: object
 *                       description: Original staking record
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "stake_abc123"
 *                         assetName:
 *                           type: string
 *                           example: "WIWI"
 *                         amountToStake:
 *                           type: number
 *                           example: 1000
 *                         lockUpPeriod:
 *                           type: string
 *                           example: "SIX_MONTHS"
 *                         status:
 *                           type: string
 *                           example: "ACTIVE"
 *                         stakeStartDate:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-08-29T12:00:00.000Z"
 *                         stakeEndDate:
 *                           type: string
 *                           format: date-time
 *                           example: "2026-02-28T12:00:00.000Z"
 *                         estAPY:
 *                           type: number
 *                           example: 21.09
 *                         estimatedInterests:
 *                           type: number
 *                           example: 210.9
 *                         accruedInterest:
 *                           type: number
 *                           example: 50.5
 *                     earningProjection:
 *                       type: object
 *                       properties:
 *                         projectedInterest:
 *                           type: number
 *                           example: 210.9
 *                         interestAccrued:
 *                           type: number
 *                           example: 50.5
 *                         nextPayoutDate:
 *                           type: string
 *                           format: date-time
 *                           example: "2026-02-28T12:00:00.000Z"
 *                     earlyWithdrawalDisclaimer:
 *                       type: object
 *                       properties:
 *                         penaltyFee:
 *                           type: string
 *                           example: "2% of Staked Amount"
 *                         forfeiture:
 *                           type: string
 *                           example: "Any Interest earned will be voided"
 *                         processingTime:
 *                           type: string
 *                           example: "2-3 business days"
 *                     penaltyCalculator:
 *                       type: object
 *                       properties:
 *                         earlyWithdrawalAmount:
 *                           type: number
 *                           example: 1000
 *                         penalty:
 *                           type: number
 *                           example: 20
 *                         netWithdrawable:
 *                           type: number
 *                           example: 980
 *       400:
 *         description: Stake ID is required
 *       401:
 *         description: Unauthorized, invalid or missing token
 *       404:
 *         description: Stake not found
 *       500:
 *         description: Error fetching stake details
 */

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

/**
 * @swagger
 * /stake/download:
 *   get:
 *     summary: Export user's active stakes as CSV
 *     description: Exports all ACTIVE staking records of the authenticated user into a CSV file, uploads it to S3/CDN, and returns the file URL.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Stake data CSV uploaded successfully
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
 *                   example: "Stake data CSV uploaded successfully"
 *                 data:
 *                   type: string
 *                   description: Public/temporary URL to the exported CSV file
 *                   example: "https://cdn.example.com/stake_data/stakes_user123.csv"
 *       401:
 *         description: Unauthorized, invalid or missing token
 *       404:
 *         description: No active stakes found for this user
 *       500:
 *         description: Error exporting stake data
 */

export async function exportStakeData(req, res) {
    try {
        const { userId, timezone } = req.user;
        if (!userId) {
            return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
        }

        // Get format from query parameter
        const format = req.query.format ? req.query.format.toLowerCase() : 'csv'; // default to csv
        if (!['csv', 'pdf'].includes(format)) {
            return sendError(res, "Invalid format", "Must be 'csv' or 'pdf'", 400);
        }

        // Fetch ACTIVE stakes for the user
        const stakes = await prisma.staking.findMany({
            where: { userId, status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
        });

        if (!stakes.length) {
            return sendError(res, new Error("No active stakes found for this user"), "Not Found", 404);
        }

        // Ensure folder exists
        if (!fs.existsSync(publicDirectoryPath)) {
            fs.mkdirSync(publicDirectoryPath, { recursive: true });
        }

        const fileName = `stakes_${userId}_${Date.now()}.${format}`;
        const filePath = path.join(publicDirectoryPath, fileName);

        if (format === 'csv') {
            // CSV generation
            const csvData = stakes.map((stake) => ({
                StakeId: stake.id,
                AssetName: stake.assetName,
                LockUpPeriod: stake.lockUpPeriod,
                AmountToStake: stake.amountToStake.toString(),
                RewardClaiming: stake.rewardClaiming,
                StakeStartDate: convertUTCToTimezone(stake.stakeStartDate, timezone),
                StakeEndDate: convertUTCToTimezone(stake.stakeEndDate, timezone),
                RedemptionDate: stake.redemptionDate ? convertUTCToTimezone(stake.redemptionDate, timezone) : "",
                EstAPY: `${stake.estAPY.toString()}%`,
                EstimatedInterests: `${stake.amountToStake.toString()} + ${stake.estimatedInterests.toString()} = ${Number(stake.amountToStake) + Number(stake.estimatedInterests)}`,
                Status: stake.status,
            }));

            const csv = new ObjectsToCsv(csvData);
            await csv.toDisk(filePath);

        } else if (format === 'pdf') {
            // PDF generation
            const doc = new PDFDocument({ margin: 30, size: 'A4' });
            const stream = fs.createWriteStream(filePath);
            doc.pipe(stream);

            doc.fontSize(18).text('Active Stakes Report', { align: 'center' });
            doc.moveDown();

            stakes.forEach((stake, index) => {
                doc.fontSize(12).text(`Stake #${index + 1}`);
                doc.text(`StakeId: ${stake.id}`);
                doc.text(`AssetName: ${stake.assetName}`);
                doc.text(`LockUpPeriod: ${stake.lockUpPeriod}`);
                doc.text(`AmountToStake: ${stake.amountToStake.toString()}`);
                doc.text(`RewardClaiming: ${stake.rewardClaiming}`);
                doc.text(`StakeStartDate: ${convertUTCToTimezone(stake.stakeStartDate, timezone)}`);
                doc.text(`StakeEndDate: ${convertUTCToTimezone(stake.stakeEndDate, timezone)}`);
                doc.text(`RedemptionDate: ${stake.redemptionDate ? convertUTCToTimezone(stake.redemptionDate, timezone) : ""}`);
                doc.text(`EstAPY: ${stake.estAPY.toString()}%`);
                doc.text(`EstimatedInterests: ${stake.amountToStake.toString()} + ${stake.estimatedInterests.toString()} = ${Number(stake.amountToStake) + Number(stake.estimatedInterests)}`);
                doc.text(`Status: ${stake.status}`);
                doc.moveDown();
            });

            doc.end();

            await new Promise((resolve, reject) => {
                stream.on('finish', resolve);
                stream.on('error', reject);
            });
        }

        // Upload to S3
        const s3Key = await uploadFile(filePath, fileName, "stake_data");
        const cdnUrl = await getObjectCdnUrl(s3Key);

        fs.unlinkSync(filePath);

        return sendSuccess(res, cdnUrl, `Stake data ${format.toUpperCase()} uploaded successfully`, 200);

    } catch (error) {
        console.error("Error exporting stake data:", error);
        logger.error("Export Stake data error:", error);
        return sendError(res, error, "Export Stake data Error");
    }
}

export async function proceedWithEarlyWithdrawalStart(req, res) {
    try {
        const { userId } = req.user;
        const { stakeId } = req.params;

        const stake = await prisma.staking.findFirst({
            where: { id: stakeId, userId, status: "ACTIVE" }
        });
        if (!stake) {
            return sendError(res, null, 'Active stake not found', 404);
        }

        if (stake.earlywithdrawAllowed !== true) {
            return sendError(res, null, 'Early withdrawal not allowed for this stake', 400);
        }

        // 🔹 Threshold validation
        const now = new Date();
        const thresholdType = stake.withdrawalThresholdType?.toLowerCase();
        const thresholdValue = Number(stake.withdrawalTimeThreshold);

        if (thresholdType && thresholdValue > 0) {
            const allowedDate = new Date(stake.stakeStartDate);

            switch (thresholdType) {
                case "day":
                case "days":
                    allowedDate.setDate(allowedDate.getDate() + thresholdValue);
                    break;

                case "month":
                case "months":
                    allowedDate.setMonth(allowedDate.getMonth() + thresholdValue);
                    break;

                case "year":
                case "years":
                    allowedDate.setFullYear(allowedDate.getFullYear() + thresholdValue);
                    break;

                default:
                    return sendError(res, null, "Invalid withdrawal threshold type", 400);
            }

            if (now < allowedDate) {
                return sendError(
                    res,
                    null,
                    `Early withdrawal allowed only after ${allowedDate.toISOString()}`,
                    400
                );
            }
        }

        // 🔹 Interest eligibility calculation based on payout period
        const stakeStart = new Date(stake.stakeStartDate);

        const monthsPassed =
            (now.getFullYear() - stakeStart.getFullYear()) * 12 +
            (now.getMonth() - stakeStart.getMonth());

        const payoutPeriod = Number(stake.interestPayoutPeriod);     // e.g., 2 months
        const totalMonths = Number(stake.totalInterestPeriod);       // e.g., 4 months
        const totalInterest = Number(stake.estimatedInterests);      // e.g., 8.667 interest

        // Completed payout cycles
        const fullCyclesCompleted = Math.floor(monthsPassed / payoutPeriod);

        let eligibleInterest = 0;

        if (fullCyclesCompleted > 0) {
            const monthlyInterest = totalInterest / totalMonths;
            eligibleInterest = fullCyclesCompleted * payoutPeriod * monthlyInterest;
        }

        // 🔹 Update staking.currentValue with eligible interest
        const updatedCurrentValue =
            Number(stake.amountToStake) + Number(eligibleInterest);

        await prisma.staking.update({
            where: { id: stake.id },
            data: {
                accruedInterest: eligibleInterest.toString(),
                currentValue: updatedCurrentValue.toString(),
                updatedAt: new Date(),
            }
        });

        // 🔹 Fetch user
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, phoneNumber: true }
        });
        if (!user || !user.email) {
            return sendError(res, null, 'Email not set', 400);
        }

        // Generate OTP for email verification
        const timezone = getTimezone(req);
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'EARLY_WITHDRAWAL', timezone);
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        // Store OTP in userOtp
        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'EARLY_WITHDRAWAL',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'EARLY_WITHDRAWAL',
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
        });

        // Create or reset early withdrawal session
        const session = await prisma.earlyWithdrawalSession.upsert({
            where: {
                userId_stakeId_unique: {
                    userId,
                    stakeId,
                },
            },
            update: {
                emailVerified: false,
                mfaVerified: false,
                updatedAt: new Date(),
            },
            create: {
                userId,
                stakeId,
                emailVerified: false,
                mfaVerified: false,
            },
        });

        return sendSuccess(res, { sessionId: session.id }, "OTP sent to email. Verify to proceed.");
    } catch (error) {
        console.error('proceedWithEarlyWithdrawalStart error:', error);
        return sendError(res, error, 'Failed to start withdrawal');
    }
}

export async function verifyEarlyWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { sessionId, otp } = req.body;

        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }

        if (!sessionId || !otp) {
            return sendError(res, "Missing fields", "sessionId and otp are required", 400);
        }

        // Fetch the Early Withdrawal Session
        const session = await prisma.earlyWithdrawalSession.findUnique({
            where: { id: sessionId },
        });

        if (!session || session.userId !== userId) {
            return sendError(res, "Not Found", "Session not found", 404);
        }

        if (session.emailVerified) {
            return sendError(res, "Already Verified", "Email OTP already verified", 400);
        }

        // Fetch user to get email and phone
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, phoneNumber: true },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        // Find OTP record
        const record = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'EARLY_WITHDRAWAL',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!record) {
            return sendError(res, "OTP not found", "No OTP found for early withdrawal", 401);
        }

        if (new Date(record.expiresAt) < new Date()) {
            await prisma.userOtp.delete({ where: { id: record.id } });
            return sendError(res, "OTP expired", "Unauthorized", 401);
        }

        if (record.code !== otp) {
            return sendError(res, "Invalid OTP", "The provided OTP is incorrect", 400);
        }

        // Update session: mark email as verified
        const updatedSession = await prisma.earlyWithdrawalSession.update({
            where: { id: sessionId },
            data: { emailVerified: true },
        });

        // Consume OTP (delete after verification)
        await prisma.userOtp.delete({ where: { id: record.id } });

        // Prepare response message
        let message;
        if (updatedSession.emailVerified && updatedSession.mfaVerified) {
            message = "Email and MFA both verified. Proceed with early withdrawal.";
        } else {
            message = updatedSession.mfaVerified
                ? "Email verified successfully. MFA already verified."
                : "Email verified successfully. MFA verification pending.";
        }

        return sendSuccess(
            res,
            {
                sessionId: updatedSession.id,
                emailVerified: updatedSession.emailVerified,
                mfaVerified: updatedSession.mfaVerified
            },
            message
        );

    } catch (error) {
        console.error("verifyEarlyWithdrawalEmailOtp error:", error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

export async function verifyEarlyWithdrawalMfa(req, res) {
    try {
        const { userId } = req.user;
        const { sessionId, mfaCode } = req.body;

        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }

        if (!sessionId || !mfaCode) {
            return sendError(res, "Missing fields", "sessionId and mfaCode are required", 400);
        }

        // Fetch early withdrawal session
        const session = await prisma.earlyWithdrawalSession.findUnique({
            where: { id: sessionId },
        });

        if (!session || session.userId !== userId) {
            return sendError(res, "Not Found", "Early withdrawal session not found", 404);
        }

        if (session.mfaVerified) {
            return sendError(res, "Already Verified", "MFA already verified", 400);
        }

        // Fetch user MFA secret
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { mfaSecret: true },
        });

        if (!user || !user.mfaSecret) {
            return sendError(res, "MFA Not Enabled", "MFA not set up for this user", 400);
        }

        // Verify MFA Code using speakeasy
        const verified = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: "base32",
            token: mfaCode,
            window: 1, // allow small time drift
        });

        if (!verified) {
            return sendError(res, "Invalid Code", "MFA code is incorrect", 401);
        }

        // Mark MFA as verified
        const updatedSession = await prisma.earlyWithdrawalSession.update({
            where: { id: sessionId },
            data: {
                mfaVerified: true,
            },
        });

        // Prepare response based on email verification status
        let message;
        if (updatedSession.emailVerified && updatedSession.mfaVerified) {
            message = "Email and MFA both verified. Proceed with early withdrawal.";
        } else {
            message = updatedSession.emailVerified
                ? "MFA verified successfully. Email already verified."
                : "MFA verified successfully. Email verification pending.";
        }

        return sendSuccess(
            res,
            {
                sessionId: updatedSession.id,
                emailVerified: updatedSession.emailVerified,
                mfaVerified: updatedSession.mfaVerified,
            },
            message
        );

    } catch (error) {
        console.error("verifyEarlyWithdrawalMfa error:", error);
        return sendError(res, "Server Error", "Something went wrong", 500);
    }
}

export async function resendEarlyWithdrawalEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { sessionId } = req.body;

        if (!userId) {
            return sendError(res, "Unauthorized", "Unauthorized", 401);
        }

        if (!sessionId) {
            return sendError(res, "Missing fields", "sessionId is required", 400);
        }

        // Fetch early withdrawal session
        const session = await prisma.earlyWithdrawalSession.findUnique({
            where: { id: sessionId },
            include: { user: true },
        });

        if (!session || session.userId !== userId) {
            return sendError(res, "Not Found", "Early withdrawal session not found", 404);
        }

        const user = session.user;

        if (!user.email) {
            return sendError(res, "Missing email", "User does not have an email address", 400);
        }

        // Generate new OTP
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes expiry

        // Send OTP email
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, "EARLY_WITHDRAWAL");
        if (!resultEmail.success) {
            return sendError(res, "Failed to send OTP email", "Email Error", 500);
        }

        // Save OTP to DB (upsert so existing record is replaced)
        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: "EARLY_WITHDRAWAL",
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                code: otp,
                expiresAt,
                purpose: "EARLY_WITHDRAWAL",
            },
        });

        return sendSuccess(res, { email: user.email, sessionId }, "Early withdrawal OTP resent successfully");
    } catch (error) {
        console.error("Error in resendEarlyWithdrawalEmailOtp:", error);
        return sendError(res, error.message || "Internal Server Error", "Server Error", 500);
    }
}

/**
 * @swagger
 * /stake/earlyWithdrawal/{stakeId}:
 *   patch:
 *     summary: Withdraw or redeem a staking
 *     description: Allows a user to withdraw staked tokens early (with penalties) or redeem normally after the lock-up period ends. Updates both the staking record and the user's token holdings.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: stakeId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The unique ID of the staking record to withdraw
 *         example: "stake_abc123"
 *     responses:
 *       200:
 *         description: Withdrawal or redemption processed successfully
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
 *                   example: "Early withdrawal processed successfully"
 *                 data:
 *                   type: object
 *                   properties:
 *                     stakeSummary:
 *                       type: object
 *                       description: Updated staking record
 *                       properties:
 *                         id:
 *                           type: string
 *                           example: "stake_abc123"
 *                         assetName:
 *                           type: string
 *                           example: "WIWI"
 *                         amountToStake:
 *                           type: number
 *                           example: 1000
 *                         status:
 *                           type: string
 *                           example: "WITHDRAW"
 *                         redemptionDate:
 *                           type: string
 *                           format: date-time
 *                           example: "2025-09-01T10:00:00.000Z"
 *                         currentValue:
 *                           type: number
 *                           example: 980
 *                     withdrawalType:
 *                       type: string
 *                       description: Indicates if it was an early withdrawal or normal redemption
 *                       enum: [EARLY, COMPLETED]
 *                       example: "EARLY"
 *                     penaltyCalculator:
 *                       type: object
 *                       properties:
 *                         earlyWithdrawalAmount:
 *                           type: number
 *                           example: 1000
 *                         penalty:
 *                           type: number
 *                           example: 20
 *                         netWithdrawable:
 *                           type: number
 *                           example: 980
 *                     tokenHoldings:
 *                       type: object
 *                       description: Updated token holdings after withdrawal
 *                       properties:
 *                         userId:
 *                           type: string
 *                           example: "user_12345"
 *                         liquidTokens:
 *                           type: number
 *                           example: 5000
 *                         stakedTokens:
 *                           type: number
 *                           example: 2000
 *       400:
 *         description: Stake ID is required
 *       401:
 *         description: Unauthorized, invalid or missing token
 *       404:
 *         description: Active stake not found
 *       500:
 *         description: Error processing withdrawal
 */

export async function proceedWithEarlyWithdrawal(req, res) {
    try {
        const { userId } = req.user;
        const { sessionId, stakeId } = req.body;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!stakeId || !sessionId) {
            return sendError(res, null, 'Missig required Fields', 400);
        }

        // 1. Validate Early Withdrawal Session
        const session = await prisma.earlyWithdrawalSession.findUnique({
            where: { id: sessionId },
        });

        if (!session || session.userId !== userId || session.stakeId !== stakeId) {
            return sendError(res, 'Session not found', 'Invalid session', 404);
        }

        if (!session.emailVerified || !session.mfaVerified) {
            return sendError(res, 'Verification pending', 'Please complete email and MFA verification before proceeding', 400);
        }

        // 2. Find the stake
        const stake = await prisma.staking.findFirst({
            where: { id: stakeId, userId, status: "ACTIVE" }
        });

        if (!stake) {
            return sendError(res, null, 'Active stake not found', 404);
        }

        const now = new Date();

        // 3. Check if early or normal redemption
        const isEarlyWithdrawal = now < stake.stakeEndDate;

        let earlyWithdrawalAmount = parseFloat(stake.amountToStake);
        let penalty = 0;
        let netWithdrawable = 0;

        if (isEarlyWithdrawal) {
            penalty = parseFloat((earlyWithdrawalAmount * 0.02).toFixed(3));
            netWithdrawable = parseFloat((earlyWithdrawalAmount - penalty).toFixed(3));
        } else {
            penalty = 0;
            netWithdrawable = parseFloat((earlyWithdrawalAmount + parseFloat(stake.estimatedInterests)).toFixed(3));
        }

        // 4. Transaction: update Staking + TokenHoldings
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

            // 🔹 Fetch PUSD token & network (assumes helper functions exist)
            const { token, network } = await getProsperaToken();
            const tokenNetwork = await getTokenNetwork(token.id, network.id);
            const userWallet = await getUserWallet(userId, tokenNetwork.id);

            if (!userWallet) {
                throw new Error("User PUSD wallet not found");
            }

            // 🔹 Update wallet balance directly
            const newBalance = new Decimal(userWallet.amount).add(netWithdrawable);
            await tx.wallet.update({
                where: { id: userWallet.id },
                data: { amount: newBalance.toFixed() },
            });

            return { updatedStake, updatedHoldings };
        });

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

/**
 * @swagger
 * /stake/dashboard/yield:
 *   get:
 *     summary: Get stake dashboard yield summary
 *     description: Fetches yield-related statistics for the user's active stakes including active stake count, average APY, current annual yield, and total yield to date.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []   # Assumes JWT authentication
 *     responses:
 *       200:
 *         description: Stake dashboard yield details fetched successfully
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
 *                   example: "STAKE DASHBOARD SUCCESS"
 *                 data:
 *                   type: object
 *                   properties:
 *                     activeStakes:
 *                       type: integer
 *                       example: 3
 *                     avgAnnualRewardRate:
 *                       type: string
 *                       description: Average APY (%) across all active stakes
 *                       example: "6.25"
 *                     currentAnnualYield:
 *                       type: string
 *                       description: Annualized yield percentage based on accrued interest
 *                       example: "5.40"
 *                     totalYieldToDate:
 *                       type: string
 *                       description: Total accrued interest across all active stakes
 *                       example: "120.50"
 *       401:
 *         description: Unauthorized - User not authenticated
 *       500:
 *         description: Error fetching stake dashboard yield
 */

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

/**
 * @swagger
 * /stake/revenue:
 *   get:
 *     summary: Get revenue graph information
 *     description: Fetches revenue graph details (based on filter, year, and status) for the logged-in user.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []   # Assumes JWT authentication
 *     parameters:
 *       - in: query
 *         name: filter
 *         schema:
 *           type: string
 *           enum: [daily, monthly, yearly]
 *         required: false
 *         description: Filter type for graph aggregation
 *         example: monthly
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         required: false
 *         description: Year for which revenue data is requested
 *         example: 2025
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ACTIVE, INACTIVE, CLOSED]
 *           default: ACTIVE
 *         required: false
 *         description: Stake status filter
 *         example: ACTIVE
 *     responses:
 *       200:
 *         description: Revenue graph information fetched successfully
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
 *                   example: "GRAPH INFO SUCCESS"
 *                 data:
 *                   type: object
 *                   description: Revenue graph details
 *                   example:
 *                     filter: "monthly"
 *                     year: 2025
 *                     revenuePoints:
 *                       - month: "Jan"
 *                         revenue: 500
 *                       - month: "Feb"
 *                         revenue: 750
 *       401:
 *         description: Unauthorized - User not authenticated
 *       500:
 *         description: Error fetching revenue
 */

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

function decimalToNumber(val) {
    if (val === null || val === undefined) return 0;
    if (typeof val === "object" && typeof val.toNumber === "function") {
        return val.toNumber();
    }
    return Number(val);
}

/**
 * Sum total values (with or without interest) for stakes active in [start, end]
 */
function sumStakeValuesInRange(stakes, start, end, includeInterest = true) {
    const startDay = dayjs(start).startOf("day");
    const endDay = dayjs(end).endOf("day");

    return stakes
        .filter((s) => {
            const stakeStart = dayjs(s.stakeStartDate);
            const stakeEnd = s.stakeEndDate ? dayjs(s.stakeEndDate) : null;
            const startsBeforeOrOnRangeEnd = stakeStart.isSameOrBefore(endDay, "day");
            const endsAfterOrOnRangeStart =
                !stakeEnd || stakeEnd.isSameOrAfter(startDay, "day");
            return startsBeforeOrOnRangeEnd && endsAfterOrOnRangeStart;
        })
        .reduce((acc, s) => {
            const principal = decimalToNumber(s.amountToStake);
            const interest = includeInterest ? decimalToNumber(s.accruedInterest) : 0;
            const currentValue = decimalToNumber(s.currentValue);

            const total = currentValue > 0 ? currentValue : principal + interest;
            return acc + (includeInterest ? total : principal);
        }, 0);
}

/**
 * @swagger
 * /stake/progress:
 *   get:
 *     summary: Get price change stake for weekly, monthly, and yearly intervals
 *     description: >
 *       Provides detailed price changes over different time periods:
 *       - **Weekly**: Price changes for the last 7 days  
 *       - **Monthly**: Price changes for each week in the last 30 days  
 *       - **Yearly**: Monthly price changes for the past 12 months  
 *     tags:
 *       - stake
 *     responses:
 *       200:
 *         description: Price change data for weekly, monthly, and yearly reports
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 weekly:
 *                   type: array
 *                   description: Daily price data for the last 7 days
 *                   items:
 *                     type: object
 *                     properties:
 *                       date:
 *                         type: string
 *                         format: date
 *                         example: "2025-10-01"
 *                       day:
 *                         type: string
 *                         example: "Wednesday"
 *                       value:
 *                         type: number
 *                         example: 20083.125999999997
 *                       baseValue:
 *                         type: number
 *                         example: 20021
 *                 monthly:
 *                   type: array
 *                   description: Weekly summarized data for the past 30 days
 *                   items:
 *                     type: object
 *                     properties:
 *                       weekStart:
 *                         type: string
 *                         format: date
 *                         example: "2025-09-08"
 *                       weekEnd:
 *                         type: string
 *                         format: date
 *                         example: "2025-09-14"
 *                       label:
 *                         type: string
 *                         example: "08 Sep - 14 Sep"
 *                       value:
 *                         type: number
 *                         example: 21.482
 *                       baseValue:
 *                         type: number
 *                         example: 21
 *                 yearly:
 *                   type: array
 *                   description: Monthly price summaries for the past year
 *                   items:
 *                     type: object
 *                     properties:
 *                       year:
 *                         type: integer
 *                         example: 2025
 *                       month:
 *                         type: string
 *                         example: "October"
 *                       value:
 *                         type: number
 *                         example: 20083.125999999997
 *                       baseValue:
 *                         type: number
 *                         example: 20021
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Failed to generate report"
 */
export async function getUserStakesProgress(req, res) {
    try {
        const { userId } = req.user;
        if (!userId) return res.status(401).json({ message: "Unauthorized" });

        const since = dayjs().subtract(1, "year").toDate();

        const stakes = await prisma.staking.findMany({
            where: { userId, stakeStartDate: { gte: since } },
            select: {
                stakeStartDate: true,
                stakeEndDate: true,
                amountToStake: true,
                accruedInterest: true,
                currentValue: true,
            },
        });

        // ---------- WEEKLY (last 7 days) ----------
        const weekly = [];
        for (let i = 6; i >= 0; i--) {
            const day = dayjs().subtract(i, "day");
            const start = day.startOf("day").toDate();
            const end = day.endOf("day").toDate();

            const value = sumStakeValuesInRange(stakes, start, end, true);
            const baseValue = sumStakeValuesInRange(stakes, start, end, false);

            weekly.push({
                date: day.format("YYYY-MM-DD"),
                day: day.format("dddd"),
                value,
                baseValue,
            });
        }

        // ---------- MONTHLY (last 30 days grouped weekly) ----------
        const monthly = [];
        const daysBack = 29;
        const windowStart = dayjs().subtract(daysBack, "day").startOf("day");

        for (let i = 0; i < 5; i++) {
            const start = windowStart.add(i * 7, "day").startOf("day");
            const end = start.add(6, "day").endOf("day");

            const value = sumStakeValuesInRange(stakes, start.toDate(), end.toDate(), true);
            const baseValue = sumStakeValuesInRange(stakes, start.toDate(), end.toDate(), false);

            monthly.push({
                weekStart: start.format("YYYY-MM-DD"),
                weekEnd: end.format("YYYY-MM-DD"),
                label: `${start.format("DD MMM")} - ${end.format("DD MMM")}`,
                value,
                baseValue,
            });
        }

        // ---------- YEARLY (last 12 months) ----------
        const yearly = [];
        for (let i = 11; i >= 0; i--) {
            const start = dayjs().subtract(i, "month").startOf("month");
            const end = start.endOf("month");

            const value = sumStakeValuesInRange(stakes, start.toDate(), end.toDate(), true);
            const baseValue = sumStakeValuesInRange(stakes, start.toDate(), end.toDate(), false);

            yearly.push({
                year: start.year(),
                month: start.format("MMMM"),
                value,
                baseValue,
            });
        }

        return res.json({ weekly, monthly, yearly });
    } catch (error) {
        console.error("getUserStakesProgress error:", error);
        return res.status(500).json({ message: "Something went wrong" });
    }
}

/**
 * @swagger
 * /stake/options:
 *   get:
 *     summary: Get active staking options
 *     description: Fetches a list of active staking configurations. Results are sorted by APR in descending order.
 *     tags:
 *       - stake
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Active staking configs fetched successfully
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
 *                   example: Active staking configs fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         example: "cfg_123"
 *                       name:
 *                         type: string
 *                         example: "30-Day Staking Plan"
 *                       apr:
 *                         type: number
 *                         example: 12.5
 *                       durationDays:
 *                         type: integer
 *                         example: 30
 *                       minAmount:
 *                         type: string
 *                         example: "100"
 *                       maxAmount:
 *                         type: string
 *                         example: "10000"
 *                       status:
 *                         type: string
 *                         example: "ACTIVE"
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                         example: "2025-09-01T10:15:30.000Z"
 *                       updatedAt:
 *                         type: string
 *                         format: date-time
 *                         example: "2025-09-20T12:05:45.000Z"
 *       401:
 *         description: Unauthorized - missing or invalid token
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
 *                 error:
 *                   type: string
 *                   example: Unauthorized
 *       500:
 *         description: Internal Server Error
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
 *                   example: Failed to fetch staking configs
 *                 error:
 *                   type: string
 *                   example: Detailed error message
 */
export async function getStakingOptions(req, res) {
    try {
        const filters = {
            status: 'ACTIVE', // only active configs
        };

        const configs = await prisma.stakingConfig.findMany({
            where: filters,
            orderBy: { apr: 'desc' }, // sort APR highest first
        });

        return sendSuccess(res, configs, 'Active staking configs fetched successfully');
    } catch (err) {
        logger.error('getStakingOptions error:', err);
        return sendError(res, err, 'Failed to fetch staking configs');
    }
}
