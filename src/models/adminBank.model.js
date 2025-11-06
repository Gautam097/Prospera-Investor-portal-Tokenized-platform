import env from '../config/env.js';
import prisma from '../lib/prisma.js';

export async function getActiveAdminBank(currencyId) {
    // Pick the first active bank
    const bank = await prisma.adminFiatBanks.findFirst({
        where: {
            bankCode: env.ACTIVE_BANK_CODE,
            status: 'ACTIVE'
        },
        include: {
            holdings: true, // include all holdings
        },
    });

    if (!bank) {
        throw new Error('No active admin bank available');
    }

    // Find the holding for this currency
    let holding = bank.holdings.find(h => h.currencyId === currencyId);

    // If holding doesn't exist, create it
    if (!holding) {
        holding = await prisma.adminFiatHolding.create({
            data: {
                adminBankId: bank.id,
                currencyId,
                amount: 0,
                banktransferHoldings: 0,
                cardHoldings: 0,
                applePayHoldings: 0,
            },
        });
    }

    return { bank, holding };
}
