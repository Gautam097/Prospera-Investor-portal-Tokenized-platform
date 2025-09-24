import axios from "axios";
import env from "../../config/env.js";
import { getAccessToken } from "./tokenManager.js";

const api = axios.create({
    baseURL: env.ZOHO_DESK_BASE_URL,
    headers: { orgId: env.ZOHO_ORG_ID },
});

// Attach token
api.interceptors.request.use(async (config) => {
    const token = await getAccessToken();
    config.headers.Authorization = `Bearer ${token}`;
    return config;
});

// Handle 401 and retry once
api.interceptors.response.use(
    (res) => res,
    async (err) => {
        if (err.response?.status === 401 && !err.config._retry) {
            err.config._retry = true;
            const token = await getAccessToken();
            err.config.headers.Authorization = `Bearer ${token}`;
            return api(err.config);
        }

        console.error("Zoho API Error:", {
            url: err.config?.url,
            status: err.response?.status,
            data: err.response?.data,
        });

        throw err;
    }
);

export default api;
