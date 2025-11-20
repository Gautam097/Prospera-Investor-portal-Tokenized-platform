import { fireblocks } from "../../services/fireblock/index.js";


export async function createMintingRequest(req, res) {
    try {

        const { asset, amount, destinationVaultId } = req.body;

        const args = {
            operation: "MINT",
            assetId: asset,
            source: {
                type: "VAULT_ACCOUNT",
                id: destinationVaultId,
            },
            destination: {
                type: "VAULT_ACCOUNT",
                id: destinationVaultId,
            },
            amount: amount.toFixed(), // safer than .toString()
            note: `Minting ${amount} of ${asset}`,
        };

        const fbTx = await fireblocks.createTransaction(args);

        console.log("Minting request created:", fbTx);
        res.status(201).json(fbTx);
    } catch (error) {
        console.error("Error creating minting request:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
}

export async function createBurningRequest(req, res) {
    try {
        const { asset, amount, destinationVaultId } = req.body;

        const args = {
            operation: "BURN",
            assetId: asset,
            source: {
                type: "VAULT_ACCOUNT",
                id: destinationVaultId,
            },
            destination: {
                type: "VAULT_ACCOUNT",
                id: destinationVaultId,
            },
            amount: amount.toFixed(), // safer than .toString()
            note: `Minting ${amount} of ${asset}`,
        };

        const fbTx = await fireblocks.createTransaction(args);

        console.log("Minting request created:", fbTx);
        res.status(201).json(fbTx);
    } catch (error) {
        console.error("Error creating minting request:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
}

export async function fireblockTranscationWebhook(req, res) {
    try {
        const event = req.body;

        if (!event || !event.data) {
            return sendError(res, "Bad Request", "Invalid payload", 400);
        }

        const { data } = event;
        console.log("Received Fireblock webhook event:", data);
        
        res.status(201).json(event);
    } catch (error) {
        console.error("Error processing Fireblock webhook:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
}