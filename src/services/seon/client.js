import axios from "axios";
import env from "../../config/env.js";

const seonClient = axios.create({
    baseURL: env.SEON_API_URL,
    headers: {
        "Content-Type": "application/json"
    },
});

// Centralized error logging
seonClient.interceptors.response.use(
    res => res,
    err => {
        const status = err.response?.status || 500;
        const message = err.response?.data || err.message;
        console.error(`[SEON ERROR] (${status})`, message);
        return Promise.reject({ status, message });
    }
);

export default seonClient;
