import { FireblocksSDK } from "fireblocks-sdk";
import fs from "fs";
import path from "path";

const apiSecretPath = process.env.FIREBLOCKS_API_SECRET_PATH;
const apiKey = process.env.FIREBLOCKS_API_KEY;
const PLATFORM_VAULT_ACCOUNT_ID = process.env.PLATFORM_VAULT_ACCOUNT_ID;

console.log(apiSecretPath);

const privateKey = fs.readFileSync(path.resolve(apiSecretPath), "utf8");

export const fireblocks = new FireblocksSDK(privateKey, apiKey,'https://sandbox-api.fireblocks.io');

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
