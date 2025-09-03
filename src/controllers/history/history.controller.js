import prisma from '../../lib/prisma.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import logger from '../../utils/winston.logger.js';
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import { uploadFile, getObjectCdnUrl } from "../../services/aws/s3.js";

const publicDirectoryPath = path.join(process.cwd(), "public", "csv");
// // GET current settings

// GET BY ID
export const getByIdHistory = async (req, res) => {
  try {
    const { userId } = req.user; // from auth middleware
    if (!userId) return sendError(res, 'Unauthorized', 'Unauthorized', 401);

    let history = await prisma.cryptoTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, history, 'History settings fetched');
  } catch (err) {
    return sendError(res, err.message, 'Error History Data', 500);
  }
};

export async function getHistorylimit(req, res) {
  try {
    let data = req.body;
    const { userId } = req.user;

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
    let sortOrder = data.order === -1 ? "desc" : "asc";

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



export async function getUserHistoryDetail(req, res) {
    try {
        const { userId } = req.user;
        const { historyId } = req.params;

        if (!userId) {
            return sendError(res, 'Unauthorized', 'Unauthorized', 401);
        }

        if (!historyId) {
            return sendError(res, null, 'History ID is required', 400);
        }

        // Fetch stake
        const history = await prisma.cryptoTransaction.findFirst({
            where: {
                id: historyId,
                userId: userId
            }
        });

        if (!history) {
            return sendError(res, null, 'Stake not found', 404);
        }
            
        return sendSuccess(res, history, 'History fetched');

    } catch (error) {
        logger.error('getUserStakeDetails error:', error);
        return sendError(res, error, 'Error fetching stake details');
    }
}

export const getUsersLogs = async (req, res) => {
  try {
    const { userId } = req.user; // from auth middleware
    if (!userId) return sendError(res, 'Unauthorized', 'Unauthorized', 401);

    let history = await prisma.UserSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, history, 'Log Device fetched');
  } catch (err) {
    return sendError(res, err.message, 'Error Logs Data', 500);
  }
};


export async function exportTransactionData(req, res) {
    try {
        const { userId } = req.user;

        if (!userId) {
            return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
        }

        // Fetch ACTIVE stakes for the user
        const transection = await prisma.cryptoTransaction.findMany({
            where: { 
              userId, 
             },
        });

        if (!transection.length) {
            return sendError(res, new Error("No Transection found for this user"), "Not Found", 404);
        }

        // Convert the stake data to CSV format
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


export const getDevice = async (req, res) => {
  try {
    const { userId } = req.user;
    if (!userId) {
        return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
    }
    
    const page = parseInt(typeof req.query.page === "string" ? req.query.page : "1");
    const limit = parseInt(typeof req.query.limit === "string" ? req.query.limit : "5");

    const skip = (page - 1) * limit;

    // Fetch User Session history
    const history = await prisma.UserSession.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    });

    if (!history.length) {
      return sendSuccess(res, { sessions: [] }, "No session history found");
    }
    const sessionsWithTx = await Promise.all(
      history.map(async (session, idx) => {
        const sessionStart = session.createdAt;
        const sessionEnd =
          idx > 0 ? history[idx - 1].createdAt : new Date();

        // Fetch transactions in this session period
        const transactions = await prisma.cryptoTransaction.findMany({
          where: {
            userId,
            createdAt: {
              gte: sessionStart,
              lt: sessionEnd,
            },
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            type: true, // DEPOSIT, WITHDRAWAL, TRANSFER
            amount: true,
            createdAt: true,
            metadata: true,
          },
        });

        // Keep only unique transaction types (TRANSFER, DEPOSIT, WITHDRAWAL)
        // const seenTypes: string[] = [];
        const seenTypes = [];
        const filteredTx = transactions.filter((tx) => {
          if (!seenTypes.includes(tx.type)) {
            seenTypes.push(tx.type);
            return true;
          }
          return false;
        });

        // Add a "direction" field for frontend display
        const txWithDirection = filteredTx.map((tx) => {
          const sourceType = tx.metadata?.webhookEvent?.data?.source?.type;
          const destType = tx.metadata?.webhookEvent?.data?.destination?.type;

          let direction = "External ↔ External";

          if (tx.type === "TRANSFER") {
            if (sourceType === "VAULT_ACCOUNT" && destType === "VAULT_ACCOUNT") {
              direction = "Prospera → Prospera";
            } else if (sourceType === "VAULT_ACCOUNT" && destType !== "VAULT_ACCOUNT") {
              direction = "Prospera → External";
            } else if (sourceType !== "VAULT_ACCOUNT" && destType === "VAULT_ACCOUNT") {
              direction = "External → Prospera";
            }
          } else if (tx.type === "DEPOSIT") {
            direction = "External → Prospera";
          } else if (tx.type === "WITHDRAWAL") {
            direction = "Prospera → External";
          }

          return { ...tx, direction };
        });

        return {
          ...session,
          transactions: txWithDirection,
        };
      })
    );

    return sendSuccess(
      res,
      { sessions: sessionsWithTx },
      "Browser, Devices & Transactions fetched"
    );
  } catch (err) {
    return sendError(
      res,
      err.message,
      "Error Fetching Browser, Devices & Transactions Data",
      500
    );
  }
};



// const seenTypes = [];