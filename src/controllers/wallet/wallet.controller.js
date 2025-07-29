import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

export const addSupportedCurrency = async (req, res) => {
    try {
        const { code, name, symbol, isActive = true } = req.body;

        if (!code || !name || !symbol) {
            return res.status(400).json({ error: 'code, name, and symbol are required fields.' });
        }

        // Check if currency already exists
        const existing = await prisma.supportedCurrency.findUnique({
            where: { code },
        });

        if (existing) {
            return res.status(409).json({ error: `Currency with code ${code} already exists.` });
        }

        // Create new currency
        const newCurrency = await prisma.supportedCurrency.create({
            data: {
                code,
                name,
                symbol,
                isActive,
            },
        });

        res.status(201).json({
            success: true,
            message: 'Currency added and set as preferred for all users.',
            currency: newCurrency,
        });
    } catch (error) {
        console.error('Error adding supported currency:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};
