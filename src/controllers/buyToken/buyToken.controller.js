import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { Decimal } from '@prisma/client/runtime/library';
import ObjectsToCsv from "objects-to-csv";
import fs from "fs";
import path from "path";
import { uploadFile, generatePresignedUrl, getObjectCdnUrl } from "../../services/aws/s3.js";
import PDFDocument from "pdfkit";
import axios from "axios";
import { fireblocks } from '../../services/fireblock/index.js'; // your Fireblocks SDK wrapper
import {
  getDefaultPerferedCurrency,
  getTokenNetwork,
  getPusdTokenNetworkId,
  getUserWallet
} from '../../models/wallet.models.js';
import { generateTxHash } from '../../utils/index.js';
import { v4 as uuidv4 } from 'uuid'; // For generating referenceId if needed
import { convertToUsd } from '../../services/buyToken/index.js';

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

    // Fetch token purchases for the user
    const purchases = await prisma.tokenPurchase.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        tokenNetwork: true,
        fiatTransaction: true,
        cryptoTransaction: true,
      },
    });

    if (!purchases.length) {
      return sendError(res, new Error("No token purchases found for this user"), "Not Found", 404);
    }

    // Convert the data to CSV format
    const csvData = purchases.map((purchase) => ({
      PurchaseId: purchase.id,
      UserId: purchase.userId,
      TokenNetwork: purchase.tokenNetwork?.name || "", // assuming TokenNetwork has `name`
      AmountToken: purchase.amountToken.toString(),
      TokenPrice: purchase.tokenPrice.toString(),
      TotalCost: purchase.totalCost.toString(),
      FiatTransactionId: purchase.fiatTransactionId || "",
      FiatPaymentMethod: purchase.fiatTransaction?.paymentMethod || "",
      CryptoTransactionId: purchase.cryptoTransactionId || "",
      CryptoTxHash: purchase.cryptoTransaction?.txHash || "",
      Status: purchase.status,
      CreatedAt: purchase.createdAt,
    }));

    const csv = new ObjectsToCsv(csvData);

    // Ensure folder exists
    if (!fs.existsSync(publicDirectoryPath)) {
      fs.mkdirSync(publicDirectoryPath, { recursive: true });
    }

    const fileName = `token_purchases_${userId}.csv`;
    const filePath = path.join(publicDirectoryPath, fileName);

    // Remove if exists
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await csv.toDisk(filePath);

    // Upload CSV to S3
    const s3Key = await uploadFile(filePath, fileName, "token_purchase_data");

    // Get permanent CDN URL (if using CloudFront/CDN)
    // const cdnUrl = await getObjectCdnUrl(s3Key);

    // OR if you want temporary signed URL (expires in 1hr by default):
    const cdnUrl = await generatePresignedUrl(s3Key);

    // Delete local file after upload
    fs.unlinkSync(filePath);

    return sendSuccess(res, cdnUrl, "Token purchase data CSV uploaded successfully", 200);
  } catch (error) {
    console.error("Error exporting token purchase data:", error);
    logger.error("Export Token purchase data error:", error);
    return sendError(res, error, "Export Token purchase data Error");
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
    let data = req.body;
    const { userId } = req.user; // from auth middleware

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

    // Where clause
    let whereClause = { userId };

    // Filtering by a specific fieldName & fieldValue
    if (data.fieldName && data.fieldValue) {
      whereClause[data.fieldName] = {
        contains: data.fieldValue,
        mode: 'insensitive'
      };
    }

    // Searching multiple fields
    if (data.search) {
      const searchValue = data.search.trim();
      whereClause.OR = [
        { status: { contains: searchValue, mode: 'insensitive' } },
        { tokenNetwork: { token: { name: { contains: searchValue, mode: 'insensitive' } } } },
      ];
    }

    // Exact status filter
    if (data.status) {
      whereClause.status = data.status;
    }

    // Get total count
    let count = await prisma.tokenPurchase.count({
      where: whereClause
    });

    // Fetch paginated data
    let aggregateList = await prisma.tokenPurchase.findMany({
      where: whereClause,
      orderBy: { [sortByField]: sortOrder },
      skip: (pageNo - 1) * pageSize,
      take: pageSize,
      include: {
        tokenNetwork: {
          include: { token: true } // Get token details like symbol, name
        },
        fiatTransaction: true,
        cryptoTransaction: true
      }
    });

    if (!aggregateList.length) {
      return sendSuccess(res, { data: [], count: 0 }, "No purchase records found");
    }

    return sendSuccess(res, { data: aggregateList, count }, "Purchase records fetched successfully");

  } catch (error) {
    logger.error('listTokenPurchases error:', error);
    return sendError(res, error, 'Error fetching purchase records');
  }
}

export async function downloadPurchaseReceipt(req, res) {
  try {
    const { userId } = req.user;
    const { purchaseId } = req.params;

    if (!userId) {
      return sendError(res, new Error("Unauthorized"), "Unauthorized", 401);
    }

    // Fetch purchase
    const purchase = await prisma.tokenPurchase.findUnique({
      where: { id: purchaseId },
      include: {
        tokenNetwork: {
          include: { token: true }
        },
        fiatTransaction: true,
        cryptoTransaction: true,
      },
    });

    if (!purchase || purchase.userId !== userId) {
      return sendError(res, new Error("Purchase not found"), "Not Found", 404);
    }

    // Ensure folder exists
    if (!fs.existsSync(publicDirectoryPath)) {
      fs.mkdirSync(publicDirectoryPath, { recursive: true });
    }

    const fileName = `receipt_${purchaseId}.pdf`;
    const filePath = path.join(publicDirectoryPath, fileName);

    // Create PDF
    const doc = new PDFDocument();
    doc.pipe(fs.createWriteStream(filePath));

    doc.fontSize(18).text("Transaction Receipt", { align: "center" });
    doc.moveDown();

    doc.fontSize(12).text(`Receipt ID: ${purchase.id}`);
    doc.text(`User ID: ${purchase.userId}`);
    doc.text(`Token: ${purchase.tokenNetwork?.token?.name || ""}`);
    doc.text(`Network: ${purchase.tokenNetwork?.name || ""}`);
    doc.text(`Amount Purchased: ${purchase.amountToken.toString()}`);
    doc.text(`Price Per Token: ${purchase.tokenPrice.toString()}`);
    doc.text(`Total Cost: ${purchase.totalCost.toString()}`);
    doc.text(`Status: ${purchase.status}`);
    doc.text(`Date: ${purchase.createdAt.toLocaleString()}`);
    doc.moveDown();

    if (purchase.fiatTransaction) {
      doc.text(`Fiat Transaction ID: ${purchase.fiatTransactionId}`);
      doc.text(`Payment Method: ${purchase.fiatTransaction?.paymentMethod}`);
    }

    if (purchase.cryptoTransaction) {
      doc.text(`Crypto Transaction ID: ${purchase.cryptoTransactionId}`);
      doc.text(`Tx Hash: ${purchase.cryptoTransaction?.txHash}`);
    }

    doc.end();

    // Wait for PDF creation
    await new Promise(resolve => doc.on("finish", resolve));

    // Upload to S3
    const s3Key = await uploadFile(filePath, fileName, "token_purchase_receipts");
    const cdnUrl = await generatePresignedUrl(s3Key);

    // Delete local file
    fs.unlinkSync(filePath);

    return sendSuccess(res, cdnUrl, "Receipt generated successfully");

  } catch (error) {
    console.error("Error generating receipt:", error);
    logger.error("Download Purchase Receipt Error:", error);
    return sendError(res, error, "Error generating receipt");
  }
}

export async function convertTokenToUSD(req, res) {
  try {
    const { token, amount } = req.query;

    if (!token || !amount) {
      return sendError(res, null, "Token and amount are required", 400);
    }

    const symbol = token.toLowerCase();
    const { data } = await axios.get(process.env.COINGECKO_URL, {
      params: {
        ids: symbol,
        vs_currencies: "usd",
      },
    });

    const priceUsd = data[symbol]?.usd;
    if (priceUsd == null) {
      return sendError(res, null, `Price not found for ${symbol}`, 404);
    }

    const usdValue = parseFloat(amount) * priceUsd;
    const pusdValue = usdValue; // 1 USD = 1 PUSD

    return sendSuccess(res, {
      token: token.toUpperCase(),
      amount,
      usdValue: usdValue.toFixed(2),
      pusdValue: pusdValue.toFixed(2),
    }, "Conversion successful");
  } catch (error) {
    console.error("Conversion error:", error.message);
    return sendError(res, error, "Failed to convert token");
  }
}

export async function initiateBuyToken(req, res) {
  try {
    const { userId } = req.user;
    const { tokenId, networkId, amountToken } = req.body;

    if (!tokenId || !networkId || !amountToken) {
      return sendError(res, "Missing fields", "Bad Request", 400);
    }

    if (isNaN(amountToken) || parseFloat(amountToken) <= 0) {
      return sendError(res, "Invalid amount", "Bad Request", 400);
    }

    // 1. Validate tokenNetwork
    const tokenNetwork = await prisma.tokenNetwork.findUnique({
      where: { tokenId_networkId: { tokenId: tokenId, networkId: networkId } },
      include: { token: true, network: true },
    });
    console.log("tokenNetwork =====>>>>>", tokenNetwork)

    if (!tokenNetwork) {
      throw new Error(`TokenNetwork not found for id: ${tokenId}`);
    }

    // 2. Get user vault
    const userVault = await prisma.userVault.findUnique({
      where: { userId },
    });
    if (!userVault) {
      throw new Error("User vault not found for this user");
    }

    console.log("user vault 712 ====>>", userVault);
    // 3. Create Fireblocks deposit address (unique for this purchase)
    const fbDeposit = await fireblocks.generateNewAddress(
      userVault.fireblocksId,
      tokenNetwork.fireblocksAssetId,
      `Deposit address for token purchase`,
      `buy-${userId}-${Date.now()}`
    );

    console.log("Generated address:", fbDeposit);

    if (!fbDeposit?.address) {
      return sendError(res, "Failed to create deposit address", "Fireblocks Error", 500);
    }

    // 4. Create pending purchase record
    const purchase = await prisma.tokenPurchase.create({
      data: {
        userId,
        tokenNetworkId: tokenNetwork.id,
        amountToken: new Decimal(amountToken),
        status: "PENDING",
        depositAddress: fbDeposit.address,
      },
    });

    return sendSuccess(res, {
      purchaseId: purchase.id,
      depositAddress: fbDeposit.address,
      assetId: tokenNetwork.fireblocksAssetId,
      amountToken,
    }, "Buy token request created. Please transfer funds to the deposit address.");
  } catch (error) {
    console.error("initiateBuyToken error:", error);
    return sendError(res, "Server Error", "Failed to initiate buy token", 500);
  }
}

export async function buyTokenFiat(req, res) {
  try {
    const { userId } = req.user;
    let { paymentMethod, amount, currencyCode, referenceId, metadata } = req.body;

    if (!userId || !paymentMethod || !amount || !currencyCode) {
      return sendError(res, null, "Missing required fields", 400);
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

    const vault = await prisma.userVault.findUnique({
      where: { userId }
    });
    if (!vault) {
      return sendError(res, null, "User vault not found", 404);
    }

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

    //  Convert fiat to USD equivalent
    const usdValue = await convertToUsd(currencyCode, amount);

    console.log("usd Value of INR =====>>>", usdValue);
    const tokenPrice = new Decimal(1); // 1 PUSD = 1 USD
    const amountToken = new Decimal(usdValue).div(tokenPrice);
    const totalCost = new Decimal(amount);

    const fiatTransaction = await prisma.fiatTransaction.create({
      data: {
        userId,
        type: "PURCHASE",
        status: "COMPLETED",
        amount: totalCost,
        currencyId: supportedCurrency.id,
        paymentMethod: "BANK_TRANSFER",
        referenceId,
        metadata,
      }
    });

    const tokenPurchase = await prisma.tokenPurchase.create({
      data: {
        userId,
        tokenNetworkId: pusdTokenNetwork.id,
        amountToken,
        tokenPrice,
        totalCost,
        fiatTransactionId: fiatTransaction.id,
        status: "COMPLETED",
      }
    });

    await prisma.tokenHoldings.upsert({
      where: { userId },
      create: {
        userId,
        liquidTokens: amountToken,
      },
      update: {
        liquidTokens: { increment: amountToken },
      }
    });

    return sendSuccess(res, {
      tokenPurchase,
      issuedToken: pusdTokenNetwork.tokenId,
      amountToken: amountToken.toFixed(2),
      paymentMethod,
      totalCost: totalCost.toFixed(2),
      referenceId
    }, "Token purchase successful");

  } catch (error) {
    console.error("BuyTokenFiat error:", error);
    return sendError(res, error, "Failed to complete fiat token purchase");
  }
}

export async function buyTokenCrypto(req, res) {
  try {
    const { userId } = req.user;
    let { paymentMethod, amount, tokenId, networkId, txHash, metadata } = req.body;

    if (!userId || !paymentMethod || !amount || !tokenId || !networkId) {
      return sendError(res, null, "Missing required fields", 400);
    }

    if (paymentMethod !== "CRYPTO") {
      return sendError(res, null, "Invalid payment method", 400);
    }

    const vault = await prisma.userVault.findUnique({
      where: { userId }
    });
    if (!vault) {
      return sendError(res, null, "User vault not found", 404);
    }

     // 1. Validate tokenNetwork
    const tokenNetwork = await prisma.tokenNetwork.findUnique({
      where: { tokenId_networkId: { tokenId: tokenId, networkId: networkId } },
      include: { token: true, network: true },
    });
    console.log("tokenNetwork =====>>>>>", tokenNetwork)

    if (!tokenNetwork) {
      throw new Error(`TokenNetwork not found for id: ${tokenId}`);
    }

    const pusdNetworkId = await getPusdTokenNetworkId();
    const pusdTokenNetwork = await prisma.tokenNetwork.findUnique({
      where: { id: pusdNetworkId }
    });
    if (!pusdTokenNetwork) {
      return sendError(res, null, "PUSD token network not found", 500);
    }

    if (!txHash) {
      txHash = generateTxHash();
    }

    // Convert crypto to USD equivalent
    const network = await prisma.supportedNetwork.findUnique({
      where: { id: networkId }
    });
    if (!network) {
      return sendError(res, null, "Network not found", 404);
    }

    const usdValue = await convertToUsd(network.code, amount);

    console.log("Usd Value of Crypto =======>>>>", usdValue);
    const tokenPrice = new Decimal(1);
    const amountToken = new Decimal(usdValue).div(tokenPrice);
    const totalCost = new Decimal(amount);

    const cryptoTransaction = await prisma.cryptoTransaction.create({
      data: {
        userId,
        vaultId: vault.id,
        tokenNetworkId: tokenNetwork.id,
        type: "PURCHASE",
        status: "COMPLETED",
        amount: totalCost,
        txHash,
        metadata,
      }
    });

    const tokenPurchase = await prisma.tokenPurchase.create({
      data: {
        userId,
        tokenNetworkId: pusdTokenNetwork.id,
        amountToken,
        tokenPrice,
        totalCost,
        cryptoTransactionId: cryptoTransaction.id,
        status: "COMPLETED",
      }
    });

    await prisma.tokenHoldings.upsert({
      where: { userId },
      create: {
        userId,
        liquidTokens: amountToken,
      },
      update: {
        liquidTokens: { increment: amountToken },
      }
    });

    return sendSuccess(res, {
      tokenPurchase,
      issuedToken: pusdTokenNetwork.tokenId,
      amountToken: amountToken.toFixed(2),
      paymentMethod,
      totalCost: totalCost.toFixed(2),
      txHash
    }, "Token purchase successful");

  } catch (error) {
    console.error("BuyTokenCrypto error:", error);
    return sendError(res, error, "Failed to complete crypto token purchase");
  }
}

