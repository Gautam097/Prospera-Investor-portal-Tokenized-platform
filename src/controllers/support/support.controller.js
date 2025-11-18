import prisma from "../../lib/prisma.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import logger from "../../utils/winston.logger.js";

/**
 * @swagger
 * /support/tickets:
 *   get:
 *     summary: Fetch logged-in user's support tickets from Zoho Desk
 *     description: >
 *       This endpoint fetches all tickets associated with the authenticated user's Zoho Desk account.  
 *       It first retrieves the user's `zohoAccountId` from the database, obtains a Zoho OAuth access token using the refresh token,  
 *       and finally fetches all tickets for that Zoho contact.
 *     tags:
 *       - support
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: User tickets fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     tickets:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/ZohoTicket'
 *             example:
 *               success: true
 *               message: "User tickets fetched successfully"
 *               data:
 *                 tickets:
 *                   - id: "214726000000473015"
 *                     ticketNumber: "104"
 *                     subject: "test tickets"
 *                     status: "Open"
 *                     createdTime: "2025-10-16T11:25:32.000Z"
 *                     departmentId: "214726000000010772"
 *                     contactId: "214726000000461001"
 *                     channel: "Web"
 *                     isSpam: false
 *                     webUrl: "https://desk.zoho.in/support/prospera/ShowHomePage.do#Cases/dv/214726000000473015"
 *
 *       404:
 *         description: Zoho account not linked for the user
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Zoho account not linked for this user"
 *               error: "Not Found"
 *
 *       500:
 *         description: Server or Zoho API error
 *         content:
 *           application/json:
 *             example:
 *               success: false
 *               message: "Server Error"
 *               error: "Invalid JSON returned from Zoho Desk"
 *
 *
 * components:
 *   schemas:
 *     ZohoTicket:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         ticketNumber:
 *           type: string
 *         email:
 *           type: string
 *           nullable: true
 *         phone:
 *           type: string
 *           nullable: true
 *         subject:
 *           type: string
 *         status:
 *           type: string
 *         statusType:
 *           type: string
 *         createdTime:
 *           type: string
 *           format: date-time
 *         category:
 *           type: string
 *           nullable: true
 *         subCategory:
 *           type: string
 *           nullable: true
 *         priority:
 *           type: string
 *           nullable: true
 *         channel:
 *           type: string
 *         dueDate:
 *           type: string
 *           nullable: true
 *         departmentId:
 *           type: string
 *         contactId:
 *           type: string
 *         isSpam:
 *           type: boolean
 *         webUrl:
 *           type: string
 */
export async function getUserSupportTickets(req, res) {
    try {
        const { userId } = req.user;
        // const userId = 'cmhoctiqf0003zf07vbv6fd3k';
        // 1. Fetch user to get zohoAccountId
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { zohoAccountId: true },
        });

        if (!user || !user.zohoAccountId) {
            return sendError(res, 'Zoho account not linked for this user', 'Not Found', 404);
        }

        const zohoAccountId = user.zohoAccountId;

        // 2. Get Zoho Access Token
        let tokenResponse;
        try {
            tokenResponse = await fetch(`${process.env.ZOHO_API_BASE_URL}/token`, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    refresh_token: process.env.ZOHO_REFRESH_TOKEN,
                    client_id: process.env.ZOHO_CLIENT_ID,
                    client_secret: process.env.ZOHO_CLIENT_SECRET,
                    grant_type: "refresh_token",
                }),
            });
        } catch (err) {
            logger.error("Zoho Token API Network Error:", err);
            return sendError(res, "Cannot connect to Zoho authentication service", "Server Error", 500);
        }

        if (!tokenResponse.ok) {
            const errMsg = await tokenResponse.text().catch(() => "Unknown Zoho error");
            logger.error("Zoho Token API Error:", errMsg);
            return sendError(res, `Zoho Auth Error: ${errMsg}`, 'Server Error', 500);
        }

        let tokenJson;
        try {
            tokenJson = await tokenResponse.json();
        } catch (err) {
            return sendError(res, "Invalid JSON response from Zoho Auth API", "Server Error", 500);
        }

        const { access_token } = tokenJson;
        if (!access_token) {
            return sendError(res, 'Zoho access token missing from response', 'Server Error', 500);
        }

        // 3. Fetch user tickets from Zoho Desk
        let ticketsResponse;
        try {
            ticketsResponse = await fetch(
                `https://desk.zoho.in/api/v1/contacts/${zohoAccountId}/tickets`,
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${access_token}`,
                        "Content-Type": "application/json",
                    },
                }
            );
        } catch (err) {
            logger.error("Zoho Tickets API Network Error:", err);
            return sendError(res, "Unable to reach Zoho Desk service", "Server Error", 500);
        }

        if (!ticketsResponse.ok) {
            const errMsg = await ticketsResponse.text().catch(() => "Unknown Zoho ticket error");
            logger.error("Zoho Tickets API Error:", errMsg);
            return sendError(res, `Zoho Ticket Fetch Error: ${errMsg}`, 'Server Error', 500);
        }

        // Try parsing JSON safely
        let ticketsJson;
        try {
            ticketsJson = await ticketsResponse.json();
        } catch (err) {
            logger.error("Zoho Tickets JSON Parse Error:", err);
            return sendError(res, "Invalid JSON returned from Zoho Desk", "Server Error", 500);
        }

        // Validate structure
        if (!ticketsJson || !Array.isArray(ticketsJson.data)) {
            logger.error("Unexpected Zoho Tickets Structure:", ticketsJson);
            return sendError(res, "Unexpected response structure from Zoho Desk", "Server Error", 500);
        }

        return sendSuccess(
            res,
            { tickets: ticketsJson.data },
            "User tickets fetched successfully",
            200
        );

    } catch (error) {
        logger.error("Get User Support Tickets Error:", error);
        return sendError(res, 'Failed to fetch user support tickets', 'Server Error', 500);
    }
}