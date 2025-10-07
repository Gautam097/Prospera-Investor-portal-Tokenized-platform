import { body, param, validationResult } from "express-validator";
import { sendError } from "../utils/sendResponse.js";

export const validateBankAccountData = [
    body('accountNumber')
        .isLength({ min: 8, max: 17 })
        .matches(/^\d+$/)
        .withMessage('Account number must be 8-17 digits'),

    body('routingNumber')
        .isLength({ min: 9, max: 9 })
        .matches(/^\d{9}$/)
        .withMessage('Routing number must be exactly 9 digits'),

    body('accountType')
        .isIn(['CHECKING', 'SAVINGS', 'BUSINESS_CHECKING', 'BUSINESS_SAVINGS', 'MONEY_MARKET'])
        .withMessage('Invalid account type'),

    body('bankName')
        .isLength({ min: 2, max: 100 })
        .trim()
        .escape()
        .withMessage('Bank name is required'),

    body('accountHolderName')
        .isLength({ min: 2, max: 100 })
        .matches(/^[a-zA-Z\s.'-]+$/)
        .withMessage('Invalid account holder name'),

    body('bankCountry')
        .isLength({ min: 2 })
        .toUpperCase()
        .withMessage('Bank country name must be at least 2 characters long'),

    body('iban')
        .optional()
        .matches(/^[A-Z]{2}[0-9]{2}[A-Z0-9]{4}[0-9]{7}([A-Z0-9]?){0,16}$/)
        .withMessage('Invalid IBAN format'),

    body('swiftCode')
        .optional()
        .matches(/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/)
        .withMessage('Invalid SWIFT code format'),

    // Custom validation middleware
    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return sendError(res, errors.array().map(err => err.msg).join(', '), 'Validation failed', 400);
        }
        next();
    }
];

export const sanitizeBankInput = (req, res, next) => {
    try {
        if (req.body.accountNumber) {
            // Remove spaces, dashes, and other non-numeric characters
            req.body.accountNumber = req.body.accountNumber.replace(/[\s-]/g, '');
        }

        if (req.body.routingNumber) {
            // Remove spaces, dashes, and other non-numeric characters
            req.body.routingNumber = req.body.routingNumber.replace(/[\s-]/g, '');
        }

        if (req.body.iban) {
            // Remove spaces and convert to uppercase
            req.body.iban = req.body.iban.replace(/\s/g, '').toUpperCase();
        }

        if (req.body.swiftCode) {
            // Remove spaces and convert to uppercase
            req.body.swiftCode = req.body.swiftCode.replace(/\s/g, '').toUpperCase();
        }

        // Trim and sanitize text fields
        const textFields = ['bankName', 'accountHolderName', 'branchName', 'nickname', 'bankAddress', 'bankCity', 'bankState'];
        textFields.forEach(field => {
            if (req.body[field]) {
                req.body[field] = req.body[field].trim();
            }
        });

        next();
    } catch (error) {
        return sendError(
            res,
            'Data sanitization failed',
            'Data sanitization failed',
            400
        );
    }
};

export function getRandomSeonScore(min = 40, max = 100) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function bankAccountSeonMiddleware(req, res, next) {
    try {
        // Attach seonSecurityScore to request body
        const score = getRandomSeonScore();
        req.body.seonSecurityScore = score;

        // Check score threshold
        if (score < 80) {
            return sendError(
                res,
                'Seon score too low',
                `Bank account Seon security score is too low: ${score}`,
                400
            );
        }

        next();
    } catch (error) {
        return sendError(
            res,
            'Bank Account Seon middleware failed',
            'Bank Account Seon middleware failed',
            400
        );
    }
}


export async function cardSeonMiddleware(req, res, next) {
    try {
        const score = getRandomSeonScore();
        req.body.seonSecurityScore = score;

        // Check score threshold
        if (score < 80) {
            return sendError(
                res,
                'Seon score too low',
                `Bank account Seon security score is too low: ${score}`,
                400
            );
        }

        next();
    } catch (error) {
        return sendError(
            res,
            'Card Seon middleware failed',
            'Card Seon middleware failed',
            400
        );
    }
}