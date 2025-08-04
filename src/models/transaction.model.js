const { PrismaClient } = require('@prisma/client');
const { Decimal } = require('@prisma/client/runtime/library');

const prisma = new PrismaClient();

export async function createTransaction(data) {
    const {
        userId,
        walletId,
        type,
        amount,
        currencySymbol,
        tokenId,
        notes,
        initiatedBy,
        status = 'PENDING',
    } = data;

    try {
        const transaction = await prisma.transaction.create({
            data: {
                userId,
                walletId,
                type,
                amount: new Decimal(amount),
                currencySymbol,
                tokenId,
                notes,
                initiatedBy,
                status,
            },
        });

        return transaction;
    } catch (error) {
        console.error('Failed to create transaction:', error);
        throw new Error('Transaction creation failed');
    }
}
