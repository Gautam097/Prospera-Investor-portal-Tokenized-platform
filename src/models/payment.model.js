import {
    encryptCardNumber,
    maskCardNumber,
    sanitizeCard,
} from '../utils/card.encryption.js';

export async function saveCard(data) {
    try {
        // ---- Basic required field validation ----
        const requiredFields = [
            'userId',
            'cardNumber',
            'cvv',
            'cardHolderName',
            'expiryMonth',
            'expiryYear',
            'cardType',
        ];

        for (const field of requiredFields) {
            if (!data[field] && data[field] !== 0) {
                throw new Error(`Missing required field: ${field}`);
            }
        }

        // ---- Field format validations ----

        // Card number: digits only, length 13–19
        const cardNumberStr = String(data.cardNumber).replace(/\s+/g, '');
        if (!/^\d{13,19}$/.test(cardNumberStr)) {
            throw new Error('Invalid card number format');
        }

        // Expiry month: 1–12
        if (data.expiryMonth < 1 || data.expiryMonth > 12) {
            throw new Error('Invalid expiry month');
        }

        // Expiry year: current year or later
        const currentYear = new Date().getFullYear();
        if (data.expiryYear < currentYear) {
            throw new Error('Card expiry year cannot be in the past');
        }

        // Expiry date: must not be in the past
        const now = new Date();
        const expiryDate = new Date(data.expiryYear, data.expiryMonth - 1, 1);
        expiryDate.setMonth(expiryDate.getMonth() + 1); // move to next month
        if (expiryDate <= now) {
            throw new Error('Card is already expired');
        }

        // Cardholder name: at least 2 characters
        if (String(data.cardHolderName).trim().length < 2) {
            throw new Error('Card holder name is too short');
        }

        // ---- Encryption and saving ----
        const encryptedCardNumber = await encryptCardNumber(cardNumberStr);
        const lastFourDigits = cardNumberStr.slice(-4);
        const encryptedCvv = await encryptCardNumber(String(data.cvv));

        // If this is set as default, unset other default cards
        if (data.isDefault) {
            await prisma.userCard.updateMany({
                where: { userId: data.userId, isDefault: true },
                data: { isDefault: false },
            });
        }

        const savedCard = await prisma.userCard.create({
            data: {
                userId: data.userId,
                cardNumber: encryptedCardNumber,
                lastFourDigits,
                cvv: encryptedCvv,
                cardHolderName: data.cardHolderName.trim(),
                expiryMonth: data.expiryMonth,
                expiryYear: data.expiryYear,
                cardType: data.cardType,
                nickname: data.nickname?.trim() || null,
                isDefault: data.isDefault || false,
                isVerified: false, // Always starts as unverified
            },
        });

        return sanitizeCard(savedCard, await maskCardNumber(cardNumberStr));
    } catch (error) {
        throw new Error(`Failed to save card: ${error.message}`);
    }
}

export async function getDecryptedCard(cardId, userId) {
    const card = await prisma.userCard.findFirst({
        where: {
            id: cardId,
            userId,
            isActive: true,
        },
    });

    if (!card) return null;

    // Decrypt card number only when needed for payment
    const decryptedCardNumber = CardEncryptionService.decryptCardNumber(card.cardNumber);

    return {
        id: card.id,
        cardNumber: decryptedCardNumber,
        cardHolderName: card.cardHolderName,
        expiryMonth: card.expiryMonth,
        expiryYear: card.expiryYear,
        cardType: card.cardType,
    };
}
