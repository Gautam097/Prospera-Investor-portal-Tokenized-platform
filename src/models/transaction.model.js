import prisma from '../lib/prisma.js';
import { Decimal } from '@prisma/client/runtime/library.js';

export async function createTransaction(data) {
    const {
        userId,
        walletId = null,
        type,
        amount,
        tokenId = null,
        currencyId = null,
        isCustomToken = false,
        networkId = null,
        parentTransactionId = null,
        description = null,
        fee = null,
        initiatedBy = null,
        status = 'PENDING',
        transactionInfo = {},
    } = data;

    try {
        const transaction = await prisma.transaction.create({
            data: {
                userId,
                walletId,
                type,
                amount: new Decimal(amount),
                tokenId,
                currencyId,
                isCustomToken,
                networkId,
                parentTransactionId,
                description,
                fee: fee ? new Decimal(fee) : undefined,
                initiatedBy,
                status,
                transactionInfo: transactionInfo,
            },
        });

        return transaction;
    } catch (error) {
        console.error('Failed to create transaction:', error);
        throw new Error('Transaction creation failed');
    }
}
