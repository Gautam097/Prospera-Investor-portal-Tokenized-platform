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
        return sendSuccess(res, data, 'Zoho access token fetched successfully', 200);
    } catch (err) {
        logger.error('Zoho Auth Error:', err);
        return sendError(res, 'Failed to fetch Zoho access token', 'Server Error', 500);
    }
};

export const getZohoArticles = async (req, res) => {
    try {
        // 1. Extract token from headers
        const authHeader = req.headers['authorization'];
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return sendError(res, 'Authorization token missing or invalid', 'Unauthorized', 401);
        }

        const token = authHeader.split(' ')[1];

        // 2. Fetch Zoho Articles list
        const articlesResponse = await fetch(`https://desk.zoho.in/api/v1/articles`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Content-Type": "application/json",
            },
        });

        if (!articlesResponse.ok) {
            const error = await articlesResponse.text();
            return sendError(res, `Zoho Articles Error: ${error}`, 'Server Error', 500);
        }

        const articlesData = await articlesResponse.json();

        // 3. Fetch full details for each article
        const fullArticles = await Promise.all(
            articlesData.data.map(async (article) => {
                const detailResp = await fetch(`https://desk.zoho.in/api/v1/articles/${article.id}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                });

                if (detailResp.ok) {
                    const detailData = await detailResp.json();
                    return {
                        ...article,
                        content: detailData.answer,       // full HTML content
                    };
                }

                // fallback: return the truncated version if detail call fails
                return article;
            })
        );

        // 4. Return full articles
        return sendSuccess(res, { data: fullArticles }, 'Zoho articles fetched successfully', 200);

    } catch (err) {
        logger.error("Zoho Articles Fetch Error:", err);
        return sendError(res, 'Failed to fetch Zoho articles', 'Server Error', 500);
    }
};

export const getZohoArticleById = async (req, res) => {
    try {
        // 1. Extract token from headers
        const authHeader = req.headers['authorization'];
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return sendError(res, 'Authorization token missing or invalid', 'Unauthorized', 401);
        }

        const token = authHeader.split(' ')[1];

        // 2. Extract article ID from route params
        const { id } = req.params;
        if (!id) {
            return sendError(res, 'Article ID is required', 'Bad Request', 400);
        }

        // 3. Fetch Zoho Article by ID
        const articleResponse = await fetch(`https://desk.zoho.in/api/v1/articles/${id}`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Content-Type": "application/json",
            },
        });

        if (!articleResponse.ok) {
            const error = await articleResponse.text();
            return sendError(res, `Zoho Article Error: ${error}`, 'Server Error', 500);
        }

        const articleData = await articleResponse.json();

        // 4. Return Article
        return sendSuccess(res, articleData, 'Zoho article fetched successfully', 200);

    } catch (err) {
        logger.error("Zoho Article Fetch Error:", err);
        return sendError(res, 'Failed to fetch Zoho article', 'Server Error', 500);
    }
};
