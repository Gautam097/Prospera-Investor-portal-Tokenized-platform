import crypto from 'crypto';
import { getRandomSeonScore } from '../middleware/bank.middleware.js';

export async function encryptCardNumber(cardNumber) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher('aes-256-cbc', process.env.PAYMENT_ENCRYPTION_KEY);
    cipher.setAutoPadding(true);

    let encrypted = cipher.update(cardNumber, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    // Prepend IV to encrypted data
    return iv.toString('hex') + ':' + encrypted;
}

export async function decryptCardNumber(encryptedData) {
    const parts = encryptedData.split(':');
    const iv = Buffer.from(parts[0], 'hex');
    const encryptedCardNumber = parts[1];

    const decipher = crypto.createDecipher('aes-256-cbc', process.env.PAYMENT_ENCRYPTION_KEY);
    decipher.setAutoPadding(true);

    let decrypted = decipher.update(encryptedCardNumber, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
}

export async function getLastFourDigits(cardNumber) {
    return cardNumber.slice(-4);
}

export async function maskCardNumber(cardNumber) {
    return '**** **** **** ' + cardNumber.slice(-4);
}

export async function sanitizeCard(card, maskedNumber) {
    return {
        id: card.id,
        userId: card.userId,
        cardNumber: maskedNumber,
        lastFourDigits: card.lastFourDigits,
        cardHolderName: card.cardHolderName,
        expiryMonth: card.expiryMonth,
        expiryYear: card.expiryYear,
        cardType: card.cardType,
        nickname: card.nickname,
        isDefault: card.isDefault,
        isVerified: card.isVerified,
        createdAt: card.createdAt,
        updatedAt: card.updatedAt,
    };
}

export async function validateCardTrnxData(data) {
    if (!data) return { valid: false, message: "Card data is required" };

    // const score = getRandomSeonScore();
    // if (score < 80) {
    //     return { valid: false, message: `Card Seon security score is too low: ${score}` };
    // }

    // ---- Basic required field validation ----
    const requiredFields = [
        'cardNumber',
        'cvv',
        'cardHolderName',
        'expiryMonth',
        'expiryYear',
        'cardType',
    ];

    for (const field of requiredFields) {
        if (!data[field] && data[field] !== 0) {
            return { valid: false, message: `${field} is required` };
        }
    }

    // ---- Field format validations ----
    const cardNumberStr = String(data.cardNumber).replace(/\s+/g, '');
    if (!/^\d{13,19}$/.test(cardNumberStr)) {
        return { valid: false, message: `Invalid card number format` };
    }

    if (!/^\d{3,4}$/.test(String(data.cvv))) {
        return { valid: false, message: `Invalid CVV format` };
    }

    if (data.expiryMonth < 1 || data.expiryMonth > 12) {
        return { valid: false, message: `Invalid expiry month` };
    }

    const currentYear = new Date().getFullYear();
    if (data.expiryYear < currentYear) {
        return { valid: false, message: `Card expiry year cannot be in the past` };
    }

    const now = new Date();
    const expiryDate = new Date(data.expiryYear, data.expiryMonth - 1, 1);
    expiryDate.setMonth(expiryDate.getMonth() + 1);
    if (expiryDate <= now) {
        return { valid: false, message: `Card is already expired` };
    }

    if (String(data.cardHolderName).trim().length < 2) {
        return { valid: false, message: `Card holder name is too short` };
    }

    return { valid: true };
}
