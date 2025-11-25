import { fireblocks, handleFireblockBurningRequest, handleFireblockDeposit, handleFireblockMintingRequest } from "../../services/fireblock/index.js";
import { ethers } from "ethers";
import { withdrawalRequestHandler } from "../../services/withdraw/index.js";
import { sendSuccess } from "../../utils/sendResponse.js";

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

        if (data.operation === "TRANSFER") {
            // 🚨 Ignore internal transfers to Admin Vault
            if (data?.destination?.name === "Admin Vault") {
                console.log("Internal transfer to Admin Vault, ignoring.");
                return sendSuccess(res, null, "Admin Vault transfer ignored");
            }

            // Withdrawal handling
            if (event.data.extraParameters) {
                const withdrawalRequest = await prisma.cryptoWithdrawalRequest.findFirst({
                    where: {
                        id: event.data.extraParameters.customerRefId
                    }
                });
                if (withdrawalRequest && withdrawalRequest.requestType === 'WITHDRAW') {
                    return withdrawalRequestHandler(res, withdrawalRequest, event);
                }
            }

            // Deposit handling
            return handleFireblockDeposit(data, event, res);
        }
        else if (data.operation === "MINT") {
            return handleFireblockMintingRequest(data, event, res);
        }
        else if (data.operation === "BURN") {
            return handleFireblockBurningRequest(data, event, res);
        }
        else {
            console.log("Unhandled Fireblock operation type:", data.operation);
            return sendSuccess(res, "Event received. Unhandled Event", {});
        }
        res.status(201).json(event);
    } catch (error) {
        console.error("Error processing Fireblock webhook:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
}

export async function createSwapRequest(req, res) {
    try {
        const { vaultAccountId, ethAmount } = req.body;

        // Step 1: Validate inputs
        if (!vaultAccountId || !ethAmount) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Step 2: Check ETH balance
        const ethBalance = await fireblocks.getVaultAccountAsset(
            vaultAccountId,
            'ETH_TEST5'
        );

        if (parseFloat(ethBalance.available) < parseFloat(ethAmount)) {
            return res.status(400).json({ error: 'Insufficient ETH balance' });
        }

        // Step 3: Get vault address (to receive USDC)
        const vaultAccount = await fireblocks.getVaultAccountById(vaultAccountId);

        let ethAddress = vaultAccount.assets.find(a => a.id === 'ETH_TEST5')?.address;

        if (!ethAddress) {
            ethAddress = "0xf26A3b8b51F9BE50775647dB41457e2D4f0D9C50";
        }

        // Step 4: Prepare swap transaction
        const ethAmountInWei = ethers.parseEther(ethAmount.toString());
        const minUSDCOut = ethers.parseUnits('0.1', 6); // Expect at least 0.1 USDC
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        const iface = new ethers.Interface([
            'function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable returns (uint[] memory amounts)'
        ]);

        const swapPath = [
            '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14', // WETH Sepolia
            '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238'  // UNI Token (as example, replace with your USDC)
        ];


        const callData = iface.encodeFunctionData('swapExactETHForTokens', [
            minUSDCOut,
            swapPath,
            ethAddress,
            deadline
        ]);

        console.log(callData);

        // Step 5: Create Fireblocks transaction
        const transactionPayload = {
            assetId: 'ETH_TEST5',
            source: {
                type: 'VAULT_ACCOUNT',
                id: vaultAccountId
            },
            destination: {
                type: 'ONE_TIME_ADDRESS',
                oneTimeAddress: {
                    address: '0xeE567Fe1712Faf6149d80dA1E6934E354124CfE3' // Uniswap V2 Router
                }
            },
            amount: ethAmount.toString(),
            note: `Swap ${ethAmount} ETH to USDC on Sepolia`,
            extraParameters: {
                contractCallData: callData.slice(2)
            }
        };

        const transaction = await fireblocks.createTransaction(transactionPayload);

        console.log(transaction);

        // Step 6: Monitor transaction status
        let attempts = 0;
        const maxAttempts = 60;

        while (attempts < maxAttempts) {
            const txInfo = await fireblocks.getTransactionById(transaction.id);

            if (txInfo.status === 'COMPLETED') {
                return res.json({
                    success: true,
                    transactionId: transaction.id,
                    txHash: txInfo.txHash,
                    status: 'COMPLETED',
                    message: 'Swap completed successfully'
                });
            } else if (txInfo.status === 'FAILED' || txInfo.status === 'REJECTED') {
                return res.status(500).json({
                    success: false,
                    transactionId: transaction.id,
                    status: txInfo.status,
                    error: 'Swap transaction failed'
                });
            }

            await new Promise(resolve => setTimeout(resolve, 5000));
            attempts++;
        }

        res.status(202).json({
            success: true,
            transactionId: transaction.id,
            status: 'PENDING',
            message: 'Swap transaction submitted, still processing'
        });

    } catch (error) {
        console.error('Swap error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
}
