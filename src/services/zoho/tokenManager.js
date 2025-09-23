import axios from "axios";
import env from "../../config/env.js";

let accessToken = env.ZOHO_ACCESS_TOKEN;
let tokenExpiry = 0; // timestamp in ms

export async function getAccessToken() {
    const now = Date.now();

    // Reuse token if still valid
    if (accessToken && tokenExpiry > now) {
        return accessToken;
    }

    const resp = await axios.post("https://accounts.zoho.in/oauth/v2/token", null, {
        params: {
            grant_type: "refresh_token",
            refresh_token: env.ZOHO_REFRESH_TOKEN,
            client_id: env.ZOHO_CLIENT_ID,
            client_secret: env.ZOHO_CLIENT_SECRET,
        },
    });

    accessToken = resp.data.access_token;
    if (!accessToken) throw new Error("No access token returned from Zoho.");

    // Tokens last ~1h → set expiry to ~58 mins
    tokenExpiry = now + 3500 * 1000;

    return accessToken;
}
