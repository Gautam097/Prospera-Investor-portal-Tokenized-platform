import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import { uploadFile, generatePresignedUrl, getObjectCdnUrl } from "../../services/aws/s3.js";
import PDFDocument from "pdfkit";
import { fireblocks } from '../../services/fireblock/index.js'; // your Fireblocks SDK wrapper
import {
  getDefaultPerferedCurrency,
  getTokenNetwork,
  getPusdTokenNetworkId,
  getUserWallet,
  updateUserPusdWalletBalance
} from '../../models/wallet.models.js';
import { generateTxHash } from '../../utils/index.js';
import { v4 as uuidv4 } from 'uuid'; // For generating referenceId if needed
import { createFiatTransaction, createTransaction } from '../../models/transaction.model.js';
import { promisify } from 'util';
import { validateEmail } from '../../validators/index.js';
import { createPurchaseNotificationTemplate, createFiatPurchaseNotificationTemplate } from '../../services/email/templates/index.js';
import { sendEmail } from '../../services/email/index.js';

const unlinkAsync = promisify(fs.unlink);
const publicDirectoryPath = path.join(process.cwd(), "public", "csv");

/**
 * @swagger
 * /buyToken/download:
 *   get:
 *     summary: Export user's token purchase history as CSV
 *     description: >
 *       This endpoint exports the logged-in user's token purchase history in CSV format, uploads it to S3, and returns a signed URL for download.  
 *       The CSV includes purchase ID, token details, fiat/crypto transactions, amount, and status.
 *     tags:
 *       - buyToken
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Token purchase data exported successfully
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
 *                   example: Token purchase data CSV uploaded successfully
 *                 data:
 *                   type: string
 *                   example: https://your-s3-bucket-url/token_purchases_123.csv
 *       401:
 *         description: Unauthorized - User not logged in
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
 *         description: No token purchases found for this user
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
 *                   example: No token purchases found for this user
 *       500:
 *         description: Internal server error while exporting data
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
 *                   example: Export Token purchase data Error
 */

export async function exportBuyTokenTransaction(req, res) {
  try {
    const { userId } = req.user;
    if (!userId) {
      return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
    }

    const data = req.body;

    // Date filters
    let fromDate = data.fromDate ? new Date(data.fromDate) : null;
    let toDate = data.toDate ? new Date(data.toDate) : null;
    if (fromDate && isNaN(fromDate)) {
      return sendError(res, "Invalid fromDate", "fromDate must be a valid date", 400);
    }
    if (toDate && isNaN(toDate)) {
      return sendError(res, "Invalid toDate", "toDate must be a valid date", 400);
    }
    if (fromDate && toDate && fromDate > toDate) {
      return sendError(res, "Invalid date range", "fromDate cannot be later than toDate", 400);
    }
    if (fromDate) fromDate.setHours(0, 0, 0, 0);
    if (toDate) toDate.setHours(23, 59, 59, 999);

    // Transaction type filter
    const transactionType = data.transactionType
      ? data.transactionType.toLowerCase()
      : "crypto"; // default
    const allowedTypes = ["crypto", "fiat"];
    if (!allowedTypes.includes(transactionType)) {
      return sendError(res, "Invalid transactionType", "Must be 'crypto' or 'fiat'", 400);
    }

    // Type filter if provided
    const typeFilter = data.type
      ? data.type.split(",").map(t => t.trim().toUpperCase())
      : undefined;

    const statusFilter = data.status
      ? data.status.toUpperCase()
      : undefined;

    // Build where clause
    let where = {
      userId,
    };

    if (Object.keys(where).length && fromDate) {
      where.createdAt = { gte: fromDate };
    }
    if (where.createdAt && toDate) {
      where.createdAt.lte = toDate;
    } else if (toDate) {
      where.createdAt = { lte: toDate };
    }

    if (statusFilter) {
      where.status = statusFilter;
    }

    // Filter by transaction type
    if (transactionType === "crypto") {
      where.cryptoTransactionId = { not: null };
      if (typeFilter) {
        where.cryptoTransaction = {
          some: {
            type: { in: typeFilter },
          }
        };
      }
    } else {
      where.fiatTransactionId = { not: null };
      if (typeFilter) {
        where.fiatTransaction = {
          some: {
            type: { in: typeFilter },
          }
        };
      }
    }

    // Fetch token purchases with relations
    const purchases = await prisma.tokenPurchase.findMany({
      where,
      include: {
        tokenNetwork: {
          include: {
            token: true,
            network: true
          }
        },
        fiatTransaction: true,
        cryptoTransaction: true
      },
      orderBy: { createdAt: "desc" }
    });

    if (!purchases.length) {
      return sendError(res, new Error("No token purchases found"), "Not Found", 404);
    }

    // Format data for CSV
    const csvData = purchases.map((purchase) => ({
      PurchaseId: purchase.id,
      UserId: purchase.userId,
      TokenNetwork: purchase.tokenNetwork?.name || "",
      Token: purchase.tokenNetwork?.token?.code || "",
      Network: purchase.tokenNetwork?.network?.code || "",
      AmountToken: purchase.amountToken.toString(),
      TokenPrice: purchase.tokenPrice.toString(),
      TotalCost: purchase.totalCost.toString(),
      FiatTransactionId: purchase.fiatTransactionId || "",
      FiatPaymentMethod: purchase.fiatTransaction?.paymentMethod || "",
      CryptoTransactionId: purchase.cryptoTransactionId || "",
      CryptoTxHash: purchase.cryptoTransaction?.txHash || "",
      Status: purchase.status,
      CreatedAt: purchase.createdAt.toISOString(),
      UpdatedAt: purchase.updatedAt.toISOString()
    }));

    const parser = new Parser();
    const csv = parser.parse(csvData);

    res.header("Content-Type", "text/csv");
    res.attachment(`token-purchases-${transactionType}-${Date.now()}.csv`);
    return res.send(csv);

  } catch (error) {
    console.error("exportBuyTokenTransaction error:", error);
    logger.error("Export Token purchase data error:", error);
    return sendError(res, error, "Error exporting token purchase data");
  }
}

export async function getUserAvailableTokens(req, res) {
  try {
    const { userId } = req.user;
    if (!userId) return sendError(res, "Unauthorized", "Unauthorized", 401);

    // ================================
    // Fetch user with vaults and holdings
    // ================================
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferredCurrency: true,
        tokenHoldings: true,
        fiatVault: {
          include: {
            holdings: {
              include: { currency: true },
            },
          },
        },
        vault: {
          include: {
            wallets: {
              include: {
                tokenNetwork: {
                  include: {
                    token: true,
                    network: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) return sendError(res, null, "User not found", 404);

    const preferredCurrencyCode = user.preferredCurrency?.code || "USD";

    // ================================
    // Group Wallets by Token (Crypto)
    // ================================
    const wallets = (user.vault?.wallets || []).reduce((acc, wallet) => {
      const tokenCode = wallet.tokenNetwork.token.code;

      if (!acc[tokenCode]) {
        acc[tokenCode] = {
          token: wallet.tokenNetwork.token,
          totalAmount: new Decimal(0),
          networks: [],
        };
      }

      acc[tokenCode].totalAmount = acc[tokenCode].totalAmount.plus(new Decimal(wallet.amount));
      acc[tokenCode].networks.push({
        id: wallet.tokenNetwork.network.id,
        name: wallet.tokenNetwork.network.name,
        code: wallet.tokenNetwork.network.code,
        address: wallet.address,
        amount: wallet.amount,
      });

      return acc;
    }, {});

    const mergedWallets = Object.values(wallets).map((entry) => ({
      token: entry.token,
      amount: entry.totalAmount.toString(),
      networks: entry.networks,
    }));

    // ================================
    // Fiat Holdings (from fiatVault)
    // ================================
    const formattedFiatHoldings = (user.fiatVault?.holdings || []).map((fh) => ({
      currency: fh.currency.code,
      amount: fh.amount.toFixed(2),
    }));

    // ================================
    // Token Holdings (Staked + Liquid)
    // ================================
    const liquidTokens = Number(user.tokenHoldings?.liquidTokens || 0);
    const stakedTokens = Number(user.tokenHoldings?.stakedTokens || 0);
    const totalTokens = liquidTokens + stakedTokens;

    // ================================
    // Get PROSPERA Token Price
    // ================================
    const prosperaPriceEntry = await prisma.tokenPrice.findFirst({
      where: {
        token: { code: "PROSPERA" },
        quoteCurrency: { code: preferredCurrencyCode },
      },
      include: {
        token: true,
        quoteCurrency: true,
      },
    });

    const prosperaPrice = Number(prosperaPriceEntry?.price || 0);
    const tokenHoldingsValue = totalTokens * prosperaPrice;

    // ================================
    // Final Response
    // ================================
    return sendSuccess(res, {
      preferredCurrency: preferredCurrencyCode,
      wallets: mergedWallets,              // Crypto
      fiatHoldings: formattedFiatHoldings, // Fiat (from fiatVault)
      tokenHoldings: {
        liquid: liquidTokens,
        staked: stakedTokens,
        total: tokenHoldingsValue.toFixed(2),
        token: "PROSPERA",
        pricePerToken: prosperaPrice.toFixed(2),
      },
    });

  } catch (error) {
    logger.error("getUserAvailableTokens error:", error);
    return sendError(res, error, "Error fetching wallet details");
  }
}

export async function listTokenPurchases(req, res) {
  try {
    const { userId } = req.user;
    const data = req.body;

    if (!userId) {
      return sendError(res, 'Unauthorized', 'Unauthorized', 401);
    }

    // Pagination
    const page = parseInt(data.pageNo) || 1;
    const limit = parseInt(data.limit) || 10;
    const skip = (page - 1) * limit;

    // Sorting
    const sortByField = data.orderBy || "createdAt";
    const sortOrder = data.order === -1 ? "desc" : "asc";

    // Transaction type filter
    const transactionType = data.transactionType
      ? data.transactionType.toLowerCase()
      : "crypto";
    const allowedTypes = ["crypto", "fiat"];
    if (!allowedTypes.includes(transactionType)) {
      return sendError(res, "Invalid transactionType", "Must be 'crypto' or 'fiat'", 400);
    }

    // Date filters
    let fromDate = data.fromDate ? new Date(data.fromDate) : null;
    let toDate = data.toDate ? new Date(data.toDate) : null;
    if (fromDate && isNaN(fromDate)) {
      return sendError(res, "Invalid fromDate", "fromDate must be a valid date", 400);
    }
    if (toDate && isNaN(toDate)) {
      return sendError(res, "Invalid toDate", "toDate must be a valid date", 400);
    }
    if (fromDate && toDate && fromDate > toDate) {
      return sendError(res, "Invalid date range", "fromDate cannot be later than toDate", 400);
    }
    if (fromDate) fromDate.setHours(0, 0, 0, 0);
    if (toDate) toDate.setHours(23, 59, 59, 999);

    const dateFilter = {};
    if (fromDate) dateFilter.gte = fromDate;
    if (toDate) dateFilter.lte = toDate;

    // Base where clause
    const whereClause = { userId };
    if (data.status) {
      whereClause.status = data.status;
    }
    if (data.fieldName && data.fieldValue) {
      whereClause[data.fieldName] = {
        contains: data.fieldValue,
        mode: 'insensitive'
      };
    }
    if (Object.keys(dateFilter).length) {
      whereClause.createdAt = dateFilter;
    }
    if (data.search) {
      const searchValue = data.search.trim();
      whereClause.OR = [
        { status: { contains: searchValue, mode: 'insensitive' } },
        { tokenNetwork: { token: { name: { contains: searchValue, mode: 'insensitive' } } } },
      ];
    }

    let transactions = [];
    let total = 0;

    if (transactionType === "crypto") {
      total = await prisma.tokenPurchase.count({
        where: {
          ...whereClause,
          cryptoTransactionId: { not: null }
        }
      });

      transactions = await prisma.tokenPurchase.findMany({
        where: {
          ...whereClause,
          cryptoTransactionId: { not: null }
        },
        include: {
          tokenNetwork: {
            include: {
              token: true,
              network: true
            }
          },
          cryptoTransaction: true
        },
        orderBy: { [sortByField]: sortOrder },
        skip,
        take: limit
      });

    } else if (transactionType === "fiat") {
      total = await prisma.tokenPurchase.count({
        where: {
          ...whereClause,
          fiatTransactionId: { not: null }
        }
      });

      transactions = await prisma.tokenPurchase.findMany({
        where: {
          ...whereClause,
          fiatTransactionId: { not: null }
        },
        include: {
          tokenNetwork: {
            include: {
              token: true,
              network: true
            }
          },
          fiatTransaction: {
            include: {
              currency: true
            }
          }
        },
        orderBy: { [sortByField]: sortOrder },
        skip,
        take: limit
      });
    }

    return sendSuccess(res, {
      total,
      page,
      limit,
      transactionType,
      transactions
    }, "Purchase records fetched successfully");

  } catch (error) {
    console.error("listTokenPurchases error:", error);
    return sendError(res, error, "Error fetching purchase records");
  }
}

export async function initiateBuyToken(req, res) {
  try {
    const { userId } = req.user;
    const { tokenId, networkId, amountToken } = req.body;

    // 1. Validate input
    if (!tokenId || !networkId || !amountToken) {
      return sendError(res, "All fields are required", "Bad Request", 400);
    }

    if (isNaN(amountToken) || parseFloat(amountToken) <= 0) {
      return sendError(res, "Invalid purchase amount", "Bad Request", 400);
    }

    // 2. Get tokenNetwork
    const tokenNetwork = await getTokenNetwork(tokenId, networkId);
    if (!tokenNetwork) {
      return sendError(res, "Invalid token or network", "Bad Request", 400);
    }

    // 3. Get user vault
    const userVault = await prisma.userVault.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!userVault) {
      return sendError(res, "User vault not found", "Not Found", 404);
    }

    // 4. Check balance
    const wallet = await prisma.wallet.findUnique({
      where: {
        userVaultId_tokenNetworkId: {
          userVaultId: userVault.id,
          tokenNetworkId: tokenNetwork.id,
        },
      },
    });

    if (!wallet || wallet.amount.lt(amountToken)) {
      return sendError(res, "Insufficient balance", "Bad Request", 400);
    }

    // 5. Create pending token purchase record
    const purchase = await prisma.tokenPurchase.create({
      data: {
        userId,
        tokenNetworkId: tokenNetwork.id,
        amountToken: new Decimal(amountToken),
        status: "PENDING",
      },
    });

    // Fireblocks transaction payload
    const txPayload = {
      assetId: tokenNetwork.fireblocksAssetId, // token being spent
      source: {
        type: "VAULT_ACCOUNT",
        id: userVault.id, // user's vault ID
      },
      destination: {
        type: "VAULT_ACCOUNT",
        id: process.env.SYSTEM_PUSD_VAULT_ID, // 🔑 system vault where PUSD is held
      },
      amount: amountToken.toString(),
      extraParameters: {
        customerRefId: purchase.id, // track this in webhook
      },
    };

    const fireblocksTx = await fireblocks.createTransaction(txPayload);

    // 6. Save fireblocksTx ID for reference
    await prisma.tokenPurchase.update({
      where: { id: purchase.id },
      data: {
        fireblocksTransactionId: fireblocksTx.id,
      },
    });

    return sendSuccess(
      res,
      {
        purchaseId: purchase.id,
        fireblocksTransactionId: fireblocksTx.id,
        assetId: tokenNetwork.fireblocksAssetId,
        amountToken,
      },
      "Buy token request initiated successfully"
    );
  } catch (error) {
    console.error("initiateBuyToken error:", error);
    return sendError(res, "Server Error", "Failed to initiate buy token", 500);
  }
}


export async function buyTokenFiat(req, res) {
  try {
    const { userId, sessionId } = req.user;
    let { paymentMethod, amount, currencyCode, referenceId, metadata } = req.body;

    if (!paymentMethod || !amount || !currencyCode) {
      return sendError(res, null, "Missing required fields", 400);
    }

    if (!userId || !sessionId) {
      return sendError(res, 'Unauthorized', 'Unauthorized', 401);
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) {
      return sendError(res, 'User not found', 'Unauthorized', 401);
    }

    if (paymentMethod !== "FIAT") {
      return sendError(res, null, "Invalid payment method", 400);
    }

    const supportedCurrency = await prisma.supportedCurrency.findUnique({
      where: { code: currencyCode.toUpperCase() }
    });
    if (!supportedCurrency) {
      return sendError(res, null, "Unsupported currency", 400);
    }

    const vault = await prisma.userFiatVault.findUnique({
      where: { userId },
      include: {
        holdings: {
          where: { currencyId: supportedCurrency.id }
        }
      }
    });
    if (!vault) {
      return sendError(res, null, "User fiat vault not found", 404);
    }

    const fiatHolding = vault.holdings[0];
    if (!fiatHolding || new Decimal(fiatHolding.amount).lt(amount)) {
      return sendError(res, null, "Insufficient balance", 400);
    }

    const usdCurrency = await prisma.supportedCurrency.findUnique({
      where: { code: "USD" }
    });
    if (!usdCurrency) {
      return sendError(res, null, "USD currency not found", 500);
    }

    const currencyPrice = await prisma.currencyPrice.findFirst({
      where: {
        currencyId: supportedCurrency.id,
        referenceCurrencyId: usdCurrency.id
      },
      orderBy: { timestamp: 'desc' }
    });

    if (!currencyPrice) {
      return sendError(res, null, "Currency price not available", 500);
    }

    const price = new Decimal(currencyPrice.price);
    const usdValue = new Decimal(amount).times(price).toDecimalPlaces(4);
    const tokenPrice = new Decimal(1); // 1 PUSD = 1 USD
    const amountToken = usdValue.div(tokenPrice).toDecimalPlaces(4);
    const totalCost = new Decimal(amount).toDecimalPlaces(4);

    const pusdNetworkId = await getPusdTokenNetworkId();
    const pusdTokenNetwork = await prisma.tokenNetwork.findUnique({
      where: { id: pusdNetworkId }
    });
    if (!pusdTokenNetwork) {
      return sendError(res, null, "PUSD token network not found", 500);
    }

    if (!referenceId) {
      referenceId = 'REF' + uuidv4();
    }

    metadata = {
      ...metadata,
      fromCurrencyUsdValue: usdValue.toFixed(8), // USD value of spent token
      pusdUsdValue: amountToken.toFixed(8),   // USD value of issued PUSD
      fromCurrencyPriceUsd: new Decimal(currencyPrice.price).toFixed(8), // Current fromToken price in USD
      pusdPriceUsd: tokenPrice.toFixed(8),           // Current PUSD price (1 USD)
    };

    // Execute within a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create fiat transaction using transaction-aware function
      const fiatTransaction = await createFiatTransaction({
        userId,
        vaultId: vault.id,
        type: "PURCHASE",
        status: "COMPLETED",
        fromAmount: amount,
        amount: amountToken,
        currencyId: supportedCurrency.id,
        paymentMethod: "BANK_TRANSFER",
        referenceId,
        metadata,
        sessionId: sessionId,
      });

      // Decrement user's fiat balance
      await tx.fiatHolding.update({
        where: { id: fiatHolding.id },
        data: {
          amount: { decrement: new Decimal(amount) }
        }
      });

      // Create token purchase record
      const tokenPurchase = await tx.tokenPurchase.create({
        data: {
          userId,
          tokenNetworkId: pusdTokenNetwork.id,
          amountToken,
          tokenPrice,
          totalCost: new Decimal(amount),
          fiatTransactionId: fiatTransaction.id,
          status: "COMPLETED"
        }
      });

      // Update or create token holdings
      await updateUserPusdWalletBalance(userId, amountToken, 'ADD');

      return { fiatTransaction, tokenPurchase };
    }, {
      maxWait: 10000,   // how long to wait to acquire a transaction (default 2000ms)
      timeout: 20000,   // transaction must finish within 20s (default 5000ms)
    });

    // Send email after transaction is successful
    const template = await createFiatPurchaseNotificationTemplate(user.email, {
      amountToken: amountToken.toFixed(2),
      totalCost: new Decimal(amount).toFixed(2),
      paymentMethod: "FIAT",
      referenceId,
      date: new Date().toLocaleString()
    });

    const sendFiatPurchase = await sendEmail({
      to: user.email,
      subject: template.subject,
      textBody: template.textBody,
      htmlBody: template.htmlBody,
    });

    return sendSuccess(res, {
      tokenPurchase: {
        ...result.tokenPurchase,
        amountToken: amountToken.toFixed(4),
        totalCost: totalCost.toFixed(4),
      },
      issuedToken: pusdTokenNetwork.tokenId,
      amountToken: amountToken.toFixed(4),
      paymentMethod,
      totalCost: totalCost.toFixed(4),
      referenceId,
      fiatSpent: {
        symbol: supportedCurrency.code,
        amount: totalCost.toFixed(4)
      }
    }, "Token purchase successful");

  } catch (error) {
    console.error("BuyTokenFiat error:", error);
    return sendError(res, error, "Failed to complete fiat token purchase");
  }
}

export async function buyTokenCrypto(req, res) {
  const { userId, sessionId } = req.user;
  let { paymentMethod, amount, tokenId, networkId, txHash, metadata } = req.body;

  if (!paymentMethod || !amount || !tokenId || !networkId) {
    return sendError(res, null, "Missing required fields", 400);
  }

  if (!userId || !sessionId) {
    return sendError(res, 'Unauthorized', 'Unauthorized', 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user) {
    return sendError(res, 'User not found', 'Unauthorized', 401);
  }

  if (paymentMethod !== "CRYPTO") {
    return sendError(res, null, "Invalid payment method", 400);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const vault = await tx.userVault.findUnique({
        where: { userId }
      });
      if (!vault) throw new Error("User vault not found");

      const tokenNetwork = await tx.tokenNetwork.findUnique({
        where: { tokenId_networkId: { tokenId, networkId } },
        include: { token: true, network: true },
      });
      if (!tokenNetwork) throw new Error("Token network not found");

      const wallet = await tx.wallet.findUnique({
        where: {
          userVaultId_tokenNetworkId: {
            userVaultId: vault.id,
            tokenNetworkId: tokenNetwork.id,
          },
        }
      });
      if (!wallet) throw new Error("Wallet not found");

      if (new Decimal(wallet.amount).lt(new Decimal(amount))) {
        throw new Error("Insufficient balance");
      }

      const pusdNetworkId = await getPusdTokenNetworkId();
      const pusdTokenNetwork = await tx.tokenNetwork.findUnique({
        where: { id: pusdNetworkId }
      });
      if (!pusdTokenNetwork) throw new Error("PUSD token network not found");

      if (!txHash) {
        txHash = generateTxHash();
      }

      // Get USD token ID by finding the USDC token in SupportedToken
      const usdToken = await prisma.supportedCurrency.findUnique({
        where: { code: 'USD' }
      });
      if (!usdToken) {
        throw new Error("USDC token not found");
      }
      const usdTokenId = usdToken.id;

      // Find the price of the token compared to USDC
      const tokenPriceEntry = await tx.tokenPrice.findUnique({
        where: {
          tokenId_quoteCurrencyId: {
            tokenId,
            quoteCurrencyId: usdTokenId,
          }
        }
      });
      if (!tokenPriceEntry) {
        throw new Error("Token price not found");
      }

      const usdValue = new Decimal(amount)
        .times(new Decimal(tokenPriceEntry.price))
        .toDecimalPlaces(8);

      const tokenPrice = new Decimal(1); // 1 PUSD = 1 USD

      const amountToken = usdValue
        .div(tokenPrice)
        .toDecimalPlaces(8);

      const totalCost = new Decimal(amount).toDecimalPlaces(8);

      const newWalletAmount = new Decimal(wallet.amount).minus(totalCost);
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { amount: newWalletAmount.toFixed(8) }
      });

      metadata = {
        ...metadata,
        fromTokenUsdValue: usdValue.toFixed(8), // USD value of spent token
        pusdUsdValue: amountToken.toFixed(8),   // USD value of issued PUSD
        fromTokenPriceUsd: new Decimal(tokenPriceEntry.price).toFixed(8), // Current fromToken price in USD
        pusdPriceUsd: tokenPrice.toFixed(8),           // Current PUSD price (1 USD)
      };

      const cryptoTransaction = await createTransaction({
        userId,
        vaultId: vault.id,
        tokenNetworkId: tokenNetwork.id,
        type: "PURCHASE",
        status: "COMPLETED",
        fromAmount: totalCost,
        amount: amountToken,
        txHash,
        metadata,
        sessionId: sessionId,
      });

      const tokenPurchase = await tx.tokenPurchase.create({
        data: {
          userId,
          tokenNetworkId: pusdTokenNetwork.id,
          amountToken: amountToken.toFixed(8),
          tokenPrice: tokenPrice.toFixed(8),
          totalCost: totalCost,
          cryptoTransactionId: cryptoTransaction.id,
          status: "COMPLETED",
        }
      });

      await updateUserPusdWalletBalance(userId, amountToken, 'ADD');

      // Create email template
      const template = await createPurchaseNotificationTemplate(user.email, {
        amountToken: amountToken.toFixed(8),
        totalCost: totalCost.toFixed(8),
        paymentMethod: "CRYPTO",
        transactionId: cryptoTransaction.txHash,
        date: new Date().toLocaleString()
      });

      // Send email notification
      const sendCryptoPurchase = await sendEmail({
        to: user.email,
        subject: template.subject,
        textBody: template.textBody,
        htmlBody: template.htmlBody,
      });

      return sendSuccess(res, {
        tokenPurchase,
        issuedToken: pusdTokenNetwork.tokenId,
        amountToken: amountToken.toFixed(8),
        paymentMethod,
        totalCost: totalCost.toFixed(8),
        txHash,
        tokenSpent: {
          symbol: tokenNetwork.token.symbol,
          amount: new Decimal(amount).toFixed(8)
        }

      }, "Token purchase successful");
    }, {
      maxWait: 10000,
      timeout: 20000,
    });
  } catch (error) {
    console.error("BuyTokenCrypto error:", error);
    return sendError(res, error, "Failed to complete crypto token purchase");
  }
}

export async function convertTokenToUSDV2(req, res) {
  try {
    const { type, assetCode, amount } = req.query;

    if (!type || !assetCode || !amount) {
      return sendError(res, null, "Type, assetCode and amount are required", 400);
    }

    const amt = new Decimal(amount);
    let usdValue;

    if (type === "CRYPTO") {
      // Convert using TokenPrice
      const token = await prisma.supportedToken.findUnique({
        where: { code: assetCode.toUpperCase() },
      });
      if (!token) {
        return sendError(res, null, "Token not found", 404);
      }

      const usdToken = await prisma.supportedCurrency.findUnique({
        where: { code: "USD" },
      });
      if (!usdToken) {
        return sendError(res, null, "USD token not found", 500);
      }

      const priceEntry = await prisma.tokenPrice.findFirst({
        where: {
          tokenId: token.id,
          quoteCurrencyId: usdToken.id,
        },
        orderBy: { timestamp: "desc" }
      });

      if (!priceEntry) {
        return sendError(res, null, "Price for token not found", 404);
      }

      usdValue = amt.mul(priceEntry.price);

    } else if (type === "FIAT") {
      // Convert using CurrencyPrice
      const currency = await prisma.supportedCurrency.findUnique({
        where: { code: assetCode.toUpperCase() },
      });
      if (!currency) {
        return sendError(res, null, "Currency not found", 404);
      }

      const usdCurrency = await prisma.supportedCurrency.findUnique({
        where: { code: "USD" },
      });
      if (!usdCurrency) {
        return sendError(res, null, "USD currency not found", 500);
      }

      const priceEntry = await prisma.currencyPrice.findFirst({
        where: {
          currencyId: currency.id,
          referenceCurrencyId: usdCurrency.id,
        },
        orderBy: { timestamp: "desc" }
      });

      if (!priceEntry) {
        return sendError(res, null, "Price for currency not found", 404);
      }

      usdValue = amt.mul(priceEntry.price);

    } else {
      return sendError(res, null, "Invalid type, must be 'CRYPTO' or 'FIAT'", 400);
    }

    return sendSuccess(res, {
      type,
      assetCode: assetCode.toUpperCase(),
      amount: amt.toFixed(8),
      usdValue: usdValue.toFixed(8),
    }, "Conversion successful");

  } catch (error) {
    console.error("Conversion error:", error);
    return sendError(res, error, "Failed to convert asset to USD");
  }
}

export async function downloadPurchaseReceipt(req, res) {
  const { userId } = req.user;
  const { purchaseId } = req.params;

  if (!userId) {
    return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
  }

  try {
    // === Fetch purchase with all related data ===
    const purchase = await prisma.tokenPurchase.findUnique({
      where: { id: purchaseId },
      include: {
        tokenNetwork: { include: { token: true, network: true } },
        fiatTransaction: true,
        cryptoTransaction: true,
      },
    });

    if (!purchase || purchase.userId !== userId) {
      return sendError(res, new Error("Purchase not found"), "Not Found", 404);
    }

    // === Prepare temp file path ===
    const fileName = `receipt_${purchaseId}_${Date.now()}.pdf`;
    const filePath = path.join(process.cwd(), "temp", fileName);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });

    // === Initialize PDF document ===
    const doc = new PDFDocument({ margin: 50 });
    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    // === HEADER ===
    doc.fontSize(22).font("Helvetica-Bold").text("Transaction Receipt", {
      align: "center",
      underline: true,
    });
    doc.moveDown(1.5);

    // === Helper: Add a labeled row with optional wrapping ===
    const addRow = (label, value, options = {}) => {
      const { isLong = false } = options;
      const labelX = 50;
      const valueX = 250;
      const baseHeight = 25;
      const rowHeight = isLong ? baseHeight * 2.5 : baseHeight;
      const startY = doc.y;

      // Border box
      doc.rect(labelX - 5, startY - 3, 500, rowHeight).strokeColor("#ddd").stroke();

      // Label
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#333")
        .text(label, labelX, startY + 5, { width: 180 });

      // Value (with wrapping)
      doc
        .font("Helvetica")
        .fontSize(11)
        .fillColor("#000")
        .text(value || "-", valueX, startY + 5, {
          width: 280,
          height: rowHeight - 10,
        });

      doc.y = startY + rowHeight + 3;
    };

    // === Section: Main Purchase Details ===
    doc.fontSize(14).font("Helvetica-Bold").text("Purchase Details", { underline: true });
    doc.moveDown(0.8);

    addRow("Receipt ID", purchase.id);
    addRow("Token", purchase.tokenNetwork?.token?.name || "N/A");
    addRow("Network", purchase.tokenNetwork?.network?.name || "N/A");
    addRow("Amount Purchased", purchase.amountToken?.toString() || "-");
    addRow("Price Per Token", purchase.tokenPrice?.toString() || "-");
    addRow("Total Cost", purchase.totalCost?.toString() || "-");
    addRow("Status", purchase.status);
    addRow("Date", new Date(purchase.createdAt).toLocaleString());

    doc.moveDown(1.5);

    // === Section: Fiat Transaction ===
    if (purchase.fiatTransaction) {
      doc.fontSize(14).font("Helvetica-Bold").text("Fiat Transaction Details", { underline: true });
      doc.moveDown(0.6);

      addRow("Transaction ID", purchase.fiatTransactionId);
      addRow("Payment Method", purchase.fiatTransaction?.paymentMethod || "-");
      addRow("Currency", purchase.fiatTransaction?.currency || "-");
      addRow("Amount", purchase.fiatTransaction?.amount?.toString() || "-");
      doc.moveDown(1);
    }

    // === Section: Crypto Transaction ===
    if (purchase.cryptoTransaction) {
      doc.fontSize(14).font("Helvetica-Bold").text("Crypto Transaction Details", { underline: true });
      doc.moveDown(0.6);

      addRow("Transaction ID", purchase.cryptoTransactionId);
      addRow("Tx Hash", purchase.cryptoTransaction?.txHash, { isLong: true });
      addRow("Network", purchase.cryptoTransaction?.network || "-");
      addRow("Amount", purchase.cryptoTransaction?.amount?.toString() || "-");
    }

    // === FOOTER ===
    doc.moveDown(2);
    doc
      .fontSize(10)
      .fillColor("gray")
      .text("This is a system-generated receipt. No signature is required.", {
        align: "center",
      });

    // === Finalize PDF ===
    doc.end();
    await new Promise((resolve, reject) => {
      writeStream.on("finish", resolve);
      writeStream.on("error", reject);
    });

    // === Upload to S3 & return signed URL ===
    const s3Key = await uploadFile(filePath, fileName, "token_purchase_receipts");
    const cdnUrl = await generatePresignedUrl(s3Key);

    sendSuccess(res, cdnUrl, "Receipt generated successfully");

    // Cleanup temp file
    unlinkAsync(filePath).catch((err) =>
      console.error(`Failed to delete temp file ${filePath}:`, err)
    );
  } catch (error) {
    console.error("❌ Error generating purchase receipt:", error);
    sendError(res, error, "Error generating receipt");
  }
}
