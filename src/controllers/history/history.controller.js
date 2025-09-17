import prisma from '../../lib/prisma.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import logger from '../../utils/winston.logger.js';
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import { uploadFile, getObjectCdnUrl } from "../../services/aws/s3.js";
import bcrypt from 'bcrypt';
import { UAParser } from 'ua-parser-js';
import { verifyRefreshToken } from '../../utils/auth.utils.js';

const publicDirectoryPath = path.join(process.cwd(), "public", "csv");
// // GET current settings

/**
 * @swagger
 * /history/list:
 *   post:
 *     summary: Get paginated transaction history
 *     description: Fetches paginated crypto transaction history for the authenticated user. Supports filtering, searching, and sorting.
 *     tags:
 *       - history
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
 *                 example: 10
 *               pageNo:
 *                 type: integer
 *                 example: 1
 *               orderBy:
 *                 type: string
 *                 description: Field to sort by
 *                 example: "createdAt"
 *               order:
 *                 type: integer
 *                 enum: [1, -1]
 *                 description: 1 for ascending, -1 for descending
 *                 example: -1
 *               fieldName:
 *                 type: string
 *                 description: Field to filter by
 *                 example: "currency"
 *               fieldValue:
 *                 type: string
 *                 description: Value for filtering
 *                 example: "BTC"
 *               search:
 *                 type: string
 *                 description: Search term (applied on txHash, sourceAddress, destinationAddress)
 *                 example: "0xabc123"
 *     responses:
 *       200:
 *         description: Records fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: "Records fetched successfully"
 *               data:
 *                 count: 25
 *                 data:
 *                   - id: "txn_123456789"
 *                     userId: "cmer146vw0008bm0ain16nbef"
 *                     txHash: "0xabc123def456"
 *                     sourceAddress: "0x1111111111111111"
 *                     destinationAddress: "0x2222222222222222"
 *                     amount: 500.25
 *                     currency: "ETH"
 *                     status: "completed"
 *                     createdAt: "2025-09-04T10:20:30.000Z"
 *       401:
 *         description: Unauthorized – user not authenticated
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               error: "Unauthorized"
 *               message: "Unauthorized"
 *       404:
 *         description: Required fields missing (limit, pageNo)
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               error: "Required Fields"
 *               message: "limit and pageNo are required"
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               error: "Error fetching history records"
 *               message: "Unexpected error occurred"
 */

export async function getHistorylimit(req, res) {
  try {
    let data = req.body;
    const { userId } = req.user;
    // const  userId  = "cmer146vw0008bm0ain16nbef";
    // const  userId  = "cmf10tluo001p5t08wx2i5ik9";

    if (!userId) {
      return sendError(res, "Unauthorized", "Unauthorized", 401);
    }

    // Require limit and pageNo
    if (!data.limit || !data.pageNo) {
      return sendError(res, "Required Fields", "limit and pageNo are required", 404);
    }

    // Pagination
    let pageSize = parseInt(data.limit) || 10;
    let pageNo = parseInt(data.pageNo) || 1;
    let sortByField = data.orderBy || "createdAt";
    let sortOrder = !data.order 
      ? "desc" 
      : data.order === -1 
        ? "desc" 
        : "asc";

    // Where clause (like $match)
    let whereClause = { userId };

    // Filtering by a specific fieldName & fieldValue (like $regex in Mongo)
    if (data.fieldName && data.fieldValue) {
      whereClause[data.fieldName] = {
        contains: data.fieldValue,
        mode: "insensitive",
      };
    }

    // Searching multiple fields ($or in Mongo)
    if (data.search) {
      whereClause.OR = [
        { txHash: { contains: data.search.trim(), mode: "insensitive" } },
        { sourceAddress: { contains: data.search.trim(), mode: "insensitive" } },
        { destinationAddress: { contains: data.search.trim(), mode: "insensitive" } },
      ];
    }

    let count = await prisma.cryptoTransaction.count({
      where: whereClause,
    });

    // AggregateList equivalent (findMany + orderBy + skip + take)
    let aggregateList = await prisma.cryptoTransaction.findMany({
      where: whereClause,
      include: {
          tokenNetwork: {
              include: {
                  token: true,
                  network: true,
              },
          },
          vault: true,
      },
      orderBy: { [sortByField]: sortOrder },
      skip: (pageNo - 1) * pageSize,
      take: pageSize,
    });

    if (!aggregateList.length) {
      return sendSuccess(res, { data: [], count: 0 }, "No records found");
    }

    return sendSuccess(
      res,
      { data: aggregateList, count },
      "Records fetched successfully"
    );
  } catch (error) {
    logger.error("listHistory error:", error);
    return sendError(res, error, "Error fetching history records");
  }
}


/**
 * @swagger
 * /history/detail/{historyId}:
 *   get:
 *     summary: Get a specific user history record
 *     description: Fetch detailed information about a specific transaction history by its ID for the authenticated user.
 *     tags:
 *       - history
 *     security:
 *       - bearerAuth: []   # Requires JWT authentication
 *     parameters:
 *       - in: path
 *         name: historyId
 *         required: true
 *         schema:
 *           type: string
 *         description: Unique ID of the history record
 *     responses:
 *       200:
 *         description: History fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: "History fetched"
 *               data:
 *                 id: "txn_12345"
 *                 userId: "user_001"
 *                 txHash: "0xabc123..."
 *                 sourceAddress: "0x1111..."
 *                 destinationAddress: "0x2222..."
 *                 amount: 100
 *                 status: "completed"
 *                 createdAt: "2025-09-04T08:45:00.000Z"
 *       400:
 *         description: Bad Request – Missing required historyId
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "History ID is required"
 *       401:
 *         description: Unauthorized – user not authenticated
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Unauthorized"
 *       404:
 *         description: History record not found
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Transection not found"
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Error fetching Transection details"
 */

export async function getUserHistoryDetail(req, res) {
    try {
        const { userId } = req.user;
        // const  userId  = "cmf10tluo001p5t08wx2i5ik9";
        const { historyId } = req.params;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!historyId) {
            return sendError(res, null, 'History ID is required', 400);
        }

        // Fetch Transection history
        const history = await prisma.cryptoTransaction.findFirst({
            where: {
                id: historyId,
                userId: userId
            },
            include: {
                tokenNetwork: {
                    include: {
                        token: true,
                        network: true,
                    },
                },
                vault: true,
            },
        });

        if (!history) {
            return sendError(res, null, 'Transection history not found', 404);
        }
            
        return sendSuccess(res, history, 'History fetched');

    } catch (error) {
        logger.error('getUser  Details error:', error);
        return sendError(res, error, 'Error fetching Transection details');
    }
}

/**
 * @swagger
 * /history/download:
 *   get:
 *     summary: Export user's transaction history as CSV
 *     description: Fetches all crypto transactions for the authenticated user, converts them into CSV, uploads to S3 (or CDN), and returns the downloadable file URL.
 *     tags:
 *       - history
 *     security:
 *       - bearerAuth: []   # Requires JWT authentication
 *     responses:
 *       200:
 *         description: Transaction data exported successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: "Transection data CSV uploaded successfully"
 *               data: "https://cdn.example.com/transection_data/Transection_user123.csv"
 *       401:
 *         description: Unauthorized – user not authenticated
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Unauthorized"
 *       404:
 *         description: No transaction records found for this user
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Not Found"
 *       500:
 *         description: Internal server error while exporting data
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Export Transection data Error"
 */


export async function exportTransactionData(req, res) {
    try {
        const { userId } = req.user;

        if (!userId) {
            return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
        }

        // Fetch  Transection for the user
        const transection = await prisma.cryptoTransaction.findMany({
            where: { 
              userId,
             },
        });

        if (!transection.length) {
            return sendError(res, new Error("No Transection found for this user"), "Not Found", 404);
        }

        // Convert the Transection data to CSV format
        const csvData = transection.map((transection) => ({
            UserId: transection.userId,
            VaultId: transection.vaultId,
            TokenNetworkId: transection.tokenNetworkId,
            Type: transection.type,
            Status: transection.status,
            Amount: transection.amount,
            Fee: transection.fee,
            FireblocksTransactionId: transection.fireblocksTransactionId,
            txHash: transection.txHash,
            SourceAddress: transection.sourceAddress,
            DestinationAddress: transection.destinationAddress,
            Metadata: transection.metadata,
            CreatedAt: transection.createdAt,
            UpdatedAt: transection.updatedAt,
        }));

        const csv = new ObjectsToCsv(csvData);

        // Ensure folder exists
        if (!fs.existsSync(publicDirectoryPath)) {
            fs.mkdirSync(publicDirectoryPath, { recursive: true });
        }

        const fileName = `Transection_${userId}.csv`;
        const filePath = path.join(publicDirectoryPath, fileName);

        // Remove if exists
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        await csv.toDisk(filePath);

        // Upload CSV to S3
        const s3Key = await uploadFile(filePath, fileName, "transection_data");

        // Get permanent CDN URL (if using CloudFront/CDN)
        const cdnUrl = await getObjectCdnUrl(s3Key);

        // OR if you want temporary signed URL (expires in 1hr by default):
        // const cdnUrl = await generatePresignedUrl(s3Key);

        // Optionally delete local file after upload
        fs.unlinkSync(filePath);

        return sendSuccess(res, cdnUrl, "Transection data CSV uploaded successfully", 200);
    } catch (error) {
        console.error("Error exporting Transection data:", error);
        logger.error("Export Transection data error:", error);
        return sendError(res, error, "Export Transection data Error");
    }
}

/**
 * @swagger
 * /history/browser:
 *   get:
 *     summary: Get user's device sessions and transactions
 *     description: Fetches paginated session history (browser & devices) for the authenticated user along with unique transaction types (Deposit, Withdrawal, Transfer) during each session.
 *     tags:
 *       - history
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 5
 *         description: Number of records per page
 *     responses:
 *       200:
 *         description: Browser, Devices & Transactions fetched successfully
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
 *                   example: Browser, Devices & Transactions fetched
 *                 data:
 *                   type: object
 *                   properties:
 *                     sessions:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             example: "sess_123456789"
 *                           userId:
 *                             type: string
 *                             example: "cmer146vw0008bm0ain16nbef"
 *                           ipAddress:
 *                             type: string
 *                             example: "192.168.1.10"
 *                           userAgent:
 *                             type: string
 *                             example: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
 *                           createdAt:
 *                             type: string
 *                             format: date-time
 *                             example: "2025-09-04T10:20:30.000Z"
 *                           updatedAt:
 *                             type: string
 *                             format: date-time
 *                             example: "2025-09-04T11:00:00.000Z"
 *                           transactions:
 *                             type: array
 *                             items:
 *                               type: object
 *                               properties:
 *                                 id:
 *                                   type: string
 *                                   example: "txn_987654321"
 *                                 type:
 *                                   type: string
 *                                   enum: [DEPOSIT, WITHDRAWAL, TRANSFER]
 *                                   example: "TRANSFER"
 *                                 amount:
 *                                   type: number
 *                                   example: 250.75
 *                                 createdAt:
 *                                   type: string
 *                                   format: date-time
 *                                   example: "2025-09-04T10:25:30.000Z"
 *                                 metadata:
 *                                   type: object
 *                                   example:
 *                                     webhookEvent:
 *                                       data:
 *                                         source:
 *                                           type: "VAULT_ACCOUNT"
 *                                         destination:
 *                                           type: "EXTERNAL_WALLET"
 *                                 direction:
 *                                   type: string
 *                                   example: "Prospera → External"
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
 *         description: No session history found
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
 *                   example: No session history found
 *                 data:
 *                   type: object
 *                   properties:
 *                     sessions:
 *                       type: array
 *                       example: []
 *       500:
 *         description: Internal server error – Error Fetching Browser, Devices & Transactions Data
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
 *                   example: Error Fetching Browser, Devices & Transactions Data
 */



export async function getDevice(req, res) {
  try {
    const { userId } = req.user;
    // const  userId  = "cmf10tluo001p5t08wx2i5ik9";
    if (!userId) {
      return sendError(res, "Unauthorized", "User not logged in", 401);
    }

    // Pagination setup
    const page = parseInt(typeof req.query.page === "string" ? req.query.page : "1");
    const limit = parseInt(typeof req.query.limit === "string" ? req.query.limit : "5");
    const skip = (page - 1) * limit;

    // Current request IP and User-Agent
    const currentIp = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
    const parser = new UAParser(req.headers['user-agent']);
    const ua = parser.getResult();
    const currentBrowser = ua.browser.name || 'Unknown';

    // Fetch all user sessions
    let sessions = await prisma.userSession.findMany({
      where: { userId },
      orderBy: { lastActive: "desc" }, // latest first
      take: 7,
    });

    // Deduplicate by browser + IP combo
    const uniqueSessions = [];
    const seenKeys = new Set();
    for (const s of sessions) {
      const key = `${s.browser}-${s.ipAddress}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        uniqueSessions.push(s);
      }
    }
    sessions = uniqueSessions.slice(skip, skip + limit);

    // Identify current session using IP + Browser
    sessions = sessions.map(s => ({
      ...s,
      isCurrentLogin:
        s.ipAddress === currentIp &&
        s.browser === currentBrowser,
    }));

    // Put current session on top
    sessions.sort((a, b) => (b.isCurrentLogin ? 1 : 0) - (a.isCurrentLogin ? 1 : 0));

    // Fetch latest 5 transactions per session
    const sessionsWithTransactions = [];
    for (const s of sessions) {
      const fiatTransactions = await prisma.fiatTransaction.findMany({
        where: { userId, sessionId: s.id },
        include: {
            currency: true,
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      });

      const cryptoTransactions = await prisma.cryptoTransaction.findMany({
        where: { userId, sessionId: s.id },
        include: {
          tokenNetwork: { include: { token: true, network: true } },
          vault: true,
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      });

      const allTransactions = [...fiatTransactions, ...cryptoTransactions]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 5);

      sessionsWithTransactions.push({
        ...s,
        transactions: allTransactions,
      });
    }

    return sendSuccess(
      res,
      { sessions: sessionsWithTransactions },
      "Browser, Devices & Latest 5 Transactions per session fetched"
    );
  } catch (err) {
    console.error("getUserDevices error:", err);
    return sendError(res, err.message, "Failed to fetch devices and transactions", 500);
  }
}


export async function logout(req, res) {
  try {
    const { userId } = req.user;
    if (!userId) {
      return sendError(res, "Unauthorized", "User not logged in", 401);
    }

    // // Current request IP and User-Agent
    // const currentIp = req.ip || req.headers["x-forwarded-for"] || req.connection.remoteAddress;
    // const parser = new UAParser(req.headers["user-agent"]);
    // const ua = parser.getResult();
    // const currentBrowser = ua.browser.name || "Unknown";

    // // Find the current active session
    // const currentSession = await prisma.userSession.findFirst({
    //   where: {
    //     userId,
    //     ipAddress: currentIp,
    //     browser: currentBrowser,
    //     isCurrent: true,
    //   },
    //   orderBy: { lastActive: "desc" },
    // });

    // if (!currentSession) {
    //   return sendError(res, "Session not found", "No active session found", 404);
    // }
    let currentRefreshToken;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        currentRefreshToken = authHeader.split(' ')[1];
    } else if (req.cookies && req.cookies.refreshToken) {
        currentRefreshToken = req.cookies.refreshToken;
    }

    if (!currentRefreshToken) {
        return sendError(res, 'No refresh token found', 'Unauthorized', 401);
    }
    console.log(currentRefreshToken);

    // const payload = verifyRefreshToken(currentRefreshToken);
    // if (!payload || payload.userId !== userId) {
    //     return sendError(res, 'Invalid refresh token', 'Unauthorized', 401);
    // }

    // Fetch all user sessions
    const allSessions = await prisma.userSession.findMany({
        where: { userId },
    });

    // Identify current session (using refresh token match)
    let currentSession = null;
    for (const session of allSessions) {
        const isMatch = await bcrypt.compare(currentRefreshToken, session.refreshToken);
        if (isMatch) {
            currentSession = session;
            break;
        }
    }

    if (!currentSession) {
        return sendError(res, 'Current session not found', 'Unauthorized', 401);
    }


    // Update current session isCurrent -> false
    await prisma.userSession.update({
      where: { id: currentSession.id },
      data: { isCurrent: false },
    });

    return sendSuccess(res, { message: "Logged out successfully" }, "Logout successful");
  } catch (err) {
    console.error("logout error:", err);
    return sendError(res, err.message, "Failed to logout", 500);
  }
}

