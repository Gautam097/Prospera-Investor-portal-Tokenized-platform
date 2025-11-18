import prisma from "../../lib/prisma.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import logger from "../../utils/winston.logger.js";

export async function getUserSupportTickets(req, res) {
    try {
        const { userId } = req.user;

        // 1. Fetch user to get zohoAccountId
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { zohoAccountId: true },
        });

        if (!user || !user.zohoAccountId) {
            return sendError(res, 'Zoho account not linked for this user', 'Not Found', 404);
        }

        const zohoAccountId = user.zohoAccountId;

        // 2. Get Zoho Access Token (using your existing controller logic)
        const tokenResponse = await fetch(`${process.env.ZOHO_API_BASE_URL}/token`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                refresh_token: process.env.ZOHO_REFRESH_TOKEN,
                client_id: process.env.ZOHO_CLIENT_ID,
                client_secret: process.env.ZOHO_CLIENT_SECRET,
                grant_type: "refresh_token",
            }),
        });

        if (!tokenResponse.ok) {
            const errMsg = await tokenResponse.text();
            return sendError(res, `Zoho Auth Error: ${errMsg}`, 'Server Error', 500);
        }

        const { access_token } = await tokenResponse.json();

        if (!access_token) {
            return sendError(res, 'Failed to get Zoho access token', 'Server Error', 500);
        }

        // 3. Fetch user tickets from Zoho Desk
        const ticketsResponse = await fetch(
            `https://desk.zoho.in/api/v1/contacts/${zohoAccountId}/tickets`,
            {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${access_token}`,
                    "Content-Type": "application/json",
                },
            }
        );

        if (!ticketsResponse.ok) {
            const errMsg = await ticketsResponse.text();
            return sendError(res, `Zoho Ticket Fetch Error: ${errMsg}`, 'Server Error', 500);
        }

        const tickets = await ticketsResponse.json();

        return sendSuccess(res, { tickets: tickets.data }, "User tickets fetched successfully", 200);

    } catch (error) {
        logger.error("Get User Support Tickets Error:", error);
        return sendError(res, 'Failed to fetch user support tickets', 'Server Error', 500);
    }
}