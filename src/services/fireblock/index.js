import { FireblocksSDK } from "fireblocks-sdk";
import fs from "fs";
import path from "path";
import prisma from "../../lib/prisma.js";
import logger from "../../utils/winston.logger.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import { createTransaction } from "../../models/transaction.model.js";
import { Decimal } from '@prisma/client/runtime/library';
import { emitWalletNotification } from "../../websocket/websocketEmitter.js";

const apiSecretPath = process.env.FIREBLOCKS_API_SECRET_PATH;
const apiKey = process.env.FIREBLOCKS_API_KEY;
const PLATFORM_VAULT_ACCOUNT_ID = process.env.PLATFORM_VAULT_ACCOUNT_ID;
const FIREBLOCKS_API_BASE_URL = process.env.FIREBLOCKS_API_BASE_URL;

const privateKey = fs.readFileSync(path.resolve(apiSecretPath), "utf8");

export const fireblocks = new FireblocksSDK(privateKey, apiKey, FIREBLOCKS_API_BASE_URL);


/**
 * Ensure there is an Admin Vault (Parent) account
 * If it does not exist, create one with autoFuel disabled.
 */
export async function ensureAdminVault() {
    const vaults = await fireblocks.getVaultAccountsWithPageInfo({});
    let adminVault = vaults.accounts.find((v) => v.name === "Admin Vault");

    if (!adminVault) {
        console.log("No Admin Vault found. Creating...", "Admin Vault");
        adminVault = await fireblocks.createVaultAccount("Admin Vault", false, undefined, false);

        console.log("Admin Vault created:", adminVault);

        // Save in DB
        await prisma.systemConfig.upsert({
            where: { key: "ADMIN_VAULT_ID" },
            update: { value: adminVault.id },
            create: { key: "ADMIN_VAULT_ID", value: adminVault.id },
        });
    } else {
        // Ensure DB has the correct ID
        await prisma.systemConfig.upsert({
            where: { key: "ADMIN_VAULT_ID" },
            update: { value: adminVault.id },
            create: { key: "ADMIN_VAULT_ID", value: adminVault.id },
        });
    }

    return adminVault;
}

export async function createUserVault(userId) {
    try {
        const name = `PRSP-user-${userId}-vault`;

        // 1. Create vault in Fireblocks
        let vault;
        try {
            vault = await fireblocks.createVaultAccount(name, false, undefined, true);
        } catch (fireblocksErr) {
            console.error("Fireblocks vault creation failed:", {
                userId,
                error: fireblocksErr?.response?.data || fireblocksErr.message,
            });
            throw new Error(`Unable to create vault in Fireblocks. Please try again later. ${fireblocksErr?.response?.data?.message}`);
        }

        if (!vault?.id) {
            console.error("Fireblocks response missing vault id", { userId, vault });
            throw new Error("Invalid response from Fireblocks: vault not created.");
        }

        // 2. Store vault in DB
        try {
            const userVault = await prisma.userVault.create({
                data: {
                    userId,
                    fireblocksId: vault.id.toString(),
                    name: vault.name,
                    createdAt: new Date(),
                },
            });

            await prisma.userFiatVault.create({
                data: { userId },
            });

            return userVault;
        } catch (dbErr) {
            console.error("Prisma error while saving vault:", dbErr.message);
            throw new Error("Database error while saving user vault.");
        }
    } catch (err) {
        console.error("Unhandled error in createUserVault:", err.message);
        throw err; // rethrow so API layer can format proper response
    }
}

export async function createUserWallet(userId, tokenNetworkId) {
    try {
        // 1. Get user vault
        const userVault = await prisma.userVault.findUnique({
            where: { userId },
        });
        if (!userVault) {
            throw new Error("User vault not found for this user");
        }

        // 2. Get token-network mapping
        const tokenNetwork = await prisma.tokenNetwork.findUnique({
            where: { id: tokenNetworkId },
            include: { token: true, network: true },
        });
        if (!tokenNetwork) {
            throw new Error(`TokenNetwork not found for id: ${tokenNetworkId}`);
        }

        // 3. Fireblocks assetId
        const assetId = tokenNetwork.fireblocksAssetId;
        if (!assetId) {
            throw new Error(`Fireblocks assetId missing for tokenNetworkId: ${tokenNetworkId}`);
        }

        // 4. Ensure the vault asset exists
        try {
            await fireblocks.createVaultAsset(userVault.fireblocksId, assetId);
            console.log(`Vault asset ${assetId} created for vault ${userVault.fireblocksId}`);
        } catch (err) {
            const msg = err?.response?.data?.message || err?.message || "";
            const status = err?.response?.status || err?.statusCode;

            if (status === 409 || msg.toLowerCase().includes("already exists")) {
                console.log(`Vault asset ${assetId} already exists for vault ${userVault.fireblocksId}`);
            } else {
                console.error("Fireblocks API error (createVaultAsset):", err);
                throw new Error(`Failed to create vault asset in Fireblocks: ${msg}`);
            }
        }


        // 5. Get deposit address
        let depositAddress;
        try {
            depositAddress = await fireblocks.generateNewAddress(
                userVault.fireblocksId,
                assetId
            );
        } catch (err) {
            console.warn(`generateNewAddress not supported for ${assetId} in vault ${userVault.fireblocksId}:`, err.message);

            // Fallback: fetch existing deposit address
            const existing = await fireblocks.getDepositAddresses(
                userVault.fireblocksId,
                assetId
            );

            if (!existing || existing.length === 0) {
                throw new Error(`No deposit address available for ${assetId}. Please create one manually in Fireblocks Console.`);
            }

            depositAddress = existing[0];
        }

        if (!depositAddress || !depositAddress.address) {
            throw new Error("Fireblocks did not return a valid deposit address");
        }

        // 6. Store wallet in DB
        let wallet;
        try {
            wallet = await prisma.wallet.upsert({
                where: {
                    userVaultId_tokenNetworkId: {
                        userVaultId: userVault.id,
                        tokenNetworkId: tokenNetwork.id,
                    },
                },
                update: {
                    address: depositAddress.address,
                },
                create: {
                    userVaultId: userVault.id,
                    tokenNetworkId: tokenNetwork.id,
                    address: depositAddress.address,
                    amount: 0,
                },
            });
        } catch (err) {
            console.error("Database error (wallet.create):", err);
            throw new Error("Failed to save wallet in database");
        }

        return {
            success: true,
            walletId: wallet.id,
            token: tokenNetwork.token.code,
            network: tokenNetwork.network.code,
            address: wallet.address,
        };

    } catch (error) {
        console.error("createUserWallet error:", error);
        return {
            success: false,
            message: error.message || "Unexpected error while creating user wallet",
        };
    }
}

export async function getReceivingAddressFromVault(tokenSymbol, network) {
    try {
        const assetId = `${tokenSymbol}_${network}`; // e.g., USDC_ETH

        const addressResponse = await fireblocks.getDepositAddresses(
            PLATFORM_VAULT_ACCOUNT_ID,
            assetId
        );

        if (addressResponse.length === 0) {
            throw new Error(`No receiving address found for ${assetId}`);
        }

        // Return the first address (or you can filter based on description/type)
        return addressResponse[0].address;
    } catch (error) {
        console.error(`Error getting receiving address for ${tokenSymbol} on ${network}:`, error);
        throw error;
    }
}

export async function getVaultAccountIdForUser() {
    // Single shared custody vault account for deposits
    return process.env.FIREBLOCKS_CUSTODY_VAULT_ACCOUNT_ID;
}

export async function getSupportedAssets() {
    try {
        let assets = await fireblocks.listAssets();

        if (!assets || assets.length === 0) {
            console.warn("No supported assets returned from Fireblocks");
            return [];
        }

        console.log(assets.data.length, "supported assets found in Fireblocks");

        return assets.data;
    } catch (err) {
        console.error("Failed to fetch supported assets from Fireblocks:", err.message || err);
        throw new Error("Unable to fetch supported assets at this time.");
    }
}

export async function moveAssetsToAdminVault(transactionId) {
    try {
        // 1. Find transaction
        const tx = await prisma.cryptoTransaction.findUnique({
            where: { id: transactionId },
            include: {
                vault: true,
                tokenNetwork: {
                    include: {
                        network: true,
                        token: true,
                    },
                },
            },
        });

        if (!tx) {
            throw new Error("Transaction not found");
        }

        if (tx.status !== "COMPLETED") {
            throw new Error("Transaction is not COMPLETED yet");
        }

        // 🚫 Skip moving assets if token code is ETH_TEST5
        if (tx.tokenNetwork?.token?.code === "ETH_TEST5") {
            logger.info(`Skipping moveAssetsToAdminVault for ETH_TEST5, tx: ${tx.id}`);
            return { skipped: true, reason: "ETH_TEST5 test token" };
        }

        // 2. Find admin vault
        const adminVault = await prisma.systemConfig.findUnique({
            where: { key: "ADMIN_VAULT_ID" },
        });

        if (!adminVault || !adminVault.value) {
            throw new Error("Admin vault not configured properly");
        }

        // 3. Validate Fireblocks asset
        if (!tx.tokenNetwork?.network?.fireblocksAssetSuffix) {
            throw new Error("Missing Fireblocks asset mapping for this transaction");
        }

        // 4. Prepare Fireblocks transfer args
        const args = {
            assetId: tx.tokenNetwork.fireblocksAssetId,
            source: {
                type: "VAULT_ACCOUNT",
                id: tx.vault.fireblocksId,
            },
            destination: {
                type: "VAULT_ACCOUNT",
                id: adminVault.value,
            },
            amount: tx.amount.toFixed(), // safer than .toString()
            note: `Auto-move user assets to Admin Vault from tx ${tx.id}`,
        };

        // 5. Create Fireblocks transfer
        const fbTx = await fireblocks.createTransaction(args);

        if (!fbTx || !fbTx.id) {
            throw new Error("Failed to initiate Fireblocks transfer");
        }

        return fbTx;
    } catch (error) {
        logger.error("moveAssetsToAdminVault error:", error);

        if (error.response?.data) {
            // Fireblocks API error format
            throw new Error(`Fireblocks API error: ${JSON.stringify(error.response.data)}`);
        }

        throw new Error(error.message || "Failed to move assets to admin vault");
    }
}

export async function getAdminVaultId() {
    const config = await prisma.systemConfig.findUnique({
        where: { key: "ADMIN_VAULT_ID" },
    });

    if (config && config.value) {
        return config.value;
    }

    // If not found, ensure vault exists and save it
    const adminVault = await ensureAdminVault();
    return adminVault.id;
}

export async function handleFireblockDeposit(data, event, res) {
    try {
        console.log("Processing Fireblocks deposit webhook:", event);
        if (data.status !== "COMPLETED") {
            console.log("Deposit not completed, ignoring event.");
            return sendSuccess(res, null, "Event ignored");
        }

        const {
            assetId,
            destinationAddress,
            amountInfo,
            id: fireblocksTransactionId,
            sourceAddress,
        } = data;

        if (!assetId || !destinationAddress || !amountInfo?.amount) {
            return sendError(res, "Bad Data", "Missing assetId, address, or amount", 400);
        }

        const amount = parseFloat(amountInfo.amount);
        if (isNaN(amount)) {
            return sendError(res, "Invalid Amount", "Amount could not be parsed", 400);
        }

        // Step 1: Check for duplicate transaction
        const existingTx = await prisma.cryptoTransaction.findFirst({
            where: {
                metadata: {
                    path: ['fireblocksTransactionId'],
                    equals: fireblocksTransactionId
                }
            }
        });

        if (existingTx) {
            return sendSuccess(res, null, "Transaction already processed");
        }

        // Step 2: Resolve TokenNetwork by Fireblocks assetId
        const tokenNetwork = await prisma.tokenNetwork.findFirst({
            where: {
                fireblocksAssetId: assetId
            },
            include: {
                token: true,
                network: true,
            },
        });

        if (!tokenNetwork) {
            return sendError(
                res,
                "Unsupported Asset",
                `No mapping found for assetId ${assetId}`,
                400
            );
        }

        // Step 3: Find User Vault by destination address
        let userWallet = await prisma.Wallet.findFirst({
            where: {
                address: destinationAddress,
                tokenNetworkId: tokenNetwork.id,
            },
            include: {
                userVault: true,
            },
        });

        let userVault = userWallet?.userVault;  // userVault if wallet exists

        if (!userWallet) {
            userVault = await prisma.userVault.findFirst({
                where: {
                    fireblockId: data.destination?.vaultId
                },
            });

            if (!userVault) {
                return sendError(
                    res,
                    "User Vault Not Found",
                    `No user vault found for address ${destinationAddress}`,
                    404
                );
            }

            const userId = userVault.userId;
            const wallet = await createUserWallet(userId, tokenNetwork.id);

            userWallet = await prisma.wallet.findFirst({
                where: {
                    id: wallet.walletId
                },
                include: {
                    userVault: true,
                },
            });
        }

        // Step 4: Record user transaction
        const netAmount = parseFloat(data.amountInfo?.netAmount || amountInfo.amount);
        if (isNaN(netAmount)) {
            return sendError(res, "Invalid Net Amount", "Net amount could not be parsed", 400);
        }

        const userTx = await createTransaction({
            userId: userWallet.userVault.userId,
            vaultId: userWallet.userVault.id,
            tokenNetworkId: tokenNetwork.id,
            type: "DEPOSIT",
            status: "COMPLETED",
            amount: new Decimal(netAmount),
            fireblocksTransactionId,
            txHash: data.txHash || null,
            sourceAddress,
            destinationAddress,
            metadata: { webhookEvent: event },
        });

        // Step 5: Update Wallet balance
        await prisma.wallet.update({
            where: { id: userWallet.id },
            data: {
                amount: {
                    increment: new Decimal(netAmount), // Add netAmount to wallet
                },
            },
        });

        // Step 5.1: If token is PROSPERA, update TokenHoldings.liquidTokens
        if (tokenNetwork.token.code === "PUSD") {
            await prisma.tokenHoldings.upsert({
                where: { userId: userWallet.userVault.userId },
                create: {
                    userId: userWallet.userVault.userId,
                    liquidTokens: new Decimal(netAmount),
                },
                update: {
                    liquidTokens: { increment: new Decimal(netAmount) },
                },
            });
            console.log(`Updated liquidTokens for user ${userWallet.userVault.userId} by ${netAmount}`);
        }

        // Step 6: Move assets into Admin Vault
        const fbTx = await moveAssetsToAdminVault(userTx.id);

        emitWalletNotification(userWallet.userVault.userId, 'CRYPTO_DEPOSIT_COMPLETED');

        return sendSuccess(res, { userTx, fbTx }, "Transaction recorded and moved to Admin Vault");
    } catch (error) {
        console.error("Error handling Fireblock deposit:", error);
        return sendError(res, "Internal Server Error", "An error occurred while processing the deposit", 500);
    }
}

function mapFireblocksStatus(fbStatus) {
    if (!fbStatus) return "PENDING";

    const status = fbStatus.toUpperCase();

    const pendingStatuses = [
        "PENDING",
        "SUBMITTED",
        "PENDING_3RD_PARTY",
        "PENDING_SIGNATURE",
        "PENDING_AUTHORIZATION",
        "PENDING_AML_SCREENING",
        "PENDING_EMAIL_APPROVAL",
        "QUEUED",
        "BROADCASTING",
        "CONFIRMING",
        "SIGNED",
        "PROCESSING"
    ];

    if (pendingStatuses.includes(status)) return "PENDING";

    if (status === "COMPLETED") return "APPROVED";

    if (["FAILED", "REJECTED", "BLOCKED_BY_POLICY"].includes(status))
        return "REJECTED";

    if (["CANCELLED", "CANCELLING"].includes(status))
        return "EXPIRED";

    return "PENDING"; // fallback
}

export async function handleFireblockMintingRequest(data, event, res) {
    try {
        if (data?.destination?.name !== "Admin Vault") {
            console.log("Minting request not to Admin Vault, ignoring.");
            return sendSuccess(res, null, "Minting request not to Admin Vault, ignored");
        }
        const requestStatus = data.status;
        const fireblocksTransactionId = data.id;

        // Find the minting request in DB
        const mintingRequest = await prisma.mintingRequest.findFirst({
            where: {
                trnxId: fireblocksTransactionId
            }
        });
        if (!mintingRequest) {
            console.log("Minting request not found for Fireblocks transaction ID:", fireblocksTransactionId);
            return sendError(res, "Not Found", "Minting request not found", 404);
        }

        const mappedStatus = mapFireblocksStatus(requestStatus);

        // Update minting request status in DB
        await prisma.mintingRequest.update({
            where: { id: mintingRequest.id },
            data: {
                status: mappedStatus,
                fireblockResponse: event,
            }
        });

        console.log(`Minting request ${mintingRequest.id} updated to status ${mappedStatus}`);

        return sendSuccess(res, null, `Minting request status updated to ${mappedStatus}`);
    } catch (error) {
        console.error("Error handling Fireblock minting request:", error);
        return sendError(res, "Internal Server Error", "An error occurred while processing the minting request", 500);
    }
}

export async function handleFireblockBurningRequest(data, event, res) {
    try {
        if (data?.source?.name !== "Admin Vault") {
            console.log("Burning request not to Admin Vault, ignoring.");
            return sendSuccess(res, null, "Burning request not to Admin Vault, ignored");
        }
        const requestStatus = data.status;
        const fireblocksTransactionId = data.id;

        // Find the burning request in DB
        const burningRequest = await prisma.burningRequest.findFirst({
            where: {
                trnxId: fireblocksTransactionId
            }
        });
        if (!burningRequest) {
            console.log("Burning request not found for Fireblocks transaction ID:", fireblocksTransactionId);
            return sendError(res, "Not Found", "Burning request not found", 404);
        }

        const mappedStatus = mapFireblocksStatus(requestStatus);

        // Update burning request status in DB
        await prisma.burningRequest.update({
            where: { id: burningRequest.id },
            data: {
                status: mappedStatus,
                fireblockResponse: event,
            }
        });

        console.log(`Burning request ${burningRequest.id} updated to status ${mappedStatus}`);

        return sendSuccess(res, null, `Burning request status updated to ${mappedStatus}`);
    } catch (error) {
        console.error("Error handling Fireblock burning request:", error);
        return sendError(res, "Internal Server Error", "An error occurred while processing the burning request", 500);
    }
}