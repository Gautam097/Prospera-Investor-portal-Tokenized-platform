import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

export const getZohoAccessToken = async (req, res) => {
    try {
        const response = await fetch(`${process.env.ZOHO_API_BASE_URL}/token`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                refresh_token: process.env.ZOHO_REFRESH_TOKEN,
                client_id: process.env.ZOHO_CLIENT_ID,
                client_secret: process.env.ZOHO_CLIENT_SECRET,
                grant_type: "refresh_token",
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            return sendError(res, `Zoho Auth Error: ${error}`, 'Server Error', 500);
        }

        const data = await response.json();

        // Return Zoho access token response
        return sendSuccess(res, 'Zoho access token fetched successfully', data, 200);
    } catch (err) {
        logger.error('Zoho Auth Error:', err);
        return sendError(res, 'Failed to fetch Zoho access token', 'Server Error', 500);
    }
};
