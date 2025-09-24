import seonClient from "./client.js";

class SeonService {
    constructor(apiKey) {
        if (!apiKey) throw new Error("SEON_API_KEY is required");
        this.apiKey = apiKey;
    }

    async post(path, payload) {
        const { data } = await seonClient.post(path, payload, {
            headers: { "X-API-KEY": this.apiKey }
        });
        return data;
    }

    async get(path) {
        const { data } = await seonClient.get(path, {
            headers: { "X-API-KEY": this.apiKey }
        });
        return data;
    }

    checkEmail(email) {
        return this.post("/email-api/v3", { email });
    }

    checkPhone(phone) {
        return this.post("/phone-api/v2", { phone });
    }

    checkIp(ip) {
        return this.get(`/ip-api/v1/${ip}`);
    }

    checkFraud(payload) {
        return this.post("/fraud-api/v2", payload);
    }
}

export default SeonService;
