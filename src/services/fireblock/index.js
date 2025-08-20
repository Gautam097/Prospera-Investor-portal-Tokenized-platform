import { FireblocksSDK } from "fireblocks-sdk";
import fs from "fs";
import path from "path";
import prisma from "../../lib/prisma.js";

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
        console.log("Admin Vault already exists:", adminVault.id);

        // Ensure DB has the correct ID
        await prisma.systemConfig.upsert({
            where: { key: "ADMIN_VAULT_ID" },
            update: { value: adminVault.id },
            create: { key: "ADMIN_VAULT_ID", value: adminVault.id },
        });
    }

    return adminVault;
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
