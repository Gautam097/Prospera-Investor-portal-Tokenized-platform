import crypto from 'crypto';
import fetch from 'node-fetch';
import FormData from 'form-data';
import dotenv from 'dotenv';

dotenv.config();

const SUMSUB_APP_TOKEN = process.env.SUMSUB_APP_TOKEN;
const SUMSUB_SECRET_KEY = process.env.SUMSUB_SECRET_KEY;
const SUMSUB_BASE_URL = process.env.SUMSUB_BASE_URL;

function createSignature(url, method, data = null) {
    const ts = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', SUMSUB_SECRET_KEY);
    signature.update(`${ts}${method.toUpperCase()}${url}`);

    if (data) {
        signature.update(typeof data === 'string' ? data : JSON.stringify(data));
    }

    return {
        'X-App-Access-Ts': ts,
        'X-App-Access-Sig': signature.digest('hex'),
        'X-App-Token': SUMSUB_APP_TOKEN,
        'Accept': '*/*'
    };
}

async function getWebSDKLink(levelName, userId) {
    const urlPath = `/resources/sdkIntegrations/levels/${encodeURIComponent(levelName)}/websdkLink?externalUserId=${userId}`;
    const method = 'POST';

    // Body with return URLs
    const body = JSON.stringify({
        successUrl: `${process.env.CLIENT_BASE_URL}/Home`,
        errorUrl: `${process.env.CLIENT_BASE_URL}/kyc-failed`
    });

    const headers = {
        ...createSignature(urlPath, method, body),
        'Content-Type': 'application/json',
    };

    try {
        const response = await fetch(SUMSUB_BASE_URL + urlPath, {
            method,
            headers,
            body,
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('getWebSDKLink Error:', data);
            return null;
        }

        console.log("Web SDK Link Data:", data);
        return data;
    } catch (err) {
        console.error('getWebSDKLink Fetch Failed:', err);
        return null;
    }
}

async function resetUserProfile(userId) {
    const url = `/resources/applicants/${userId}/reset`;
    const method = 'POST';
    const headers = createSignature(url, method);

    try {
        const response = await fetch(SUMSUB_BASE_URL + url, {
            method,
            headers,
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('resetUserProfile Error:', data);
            return null;
        }

        console.log("Reset User Data:", data);
        return data;
    } catch (err) {
        console.error('resetUserProfile Fetch Failed:', err);
        return null;
    }
}

async function checkUserStatus(userId) {
    const url = `/resources/applicants/-;externalUserId=${userId}`;
    const method = 'GET';
    const headers = createSignature(url, method);

    try {
        const response = await fetch(SUMSUB_BASE_URL + url, {
            method,
            headers,
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('checkUserStatus Error:', data);
            return null;
        }

        console.log("User Status Data:", data);
        return data;
    } catch (err) {
        console.error('checkUserStatus Fetch Failed:', err);
        return null;
    }
}

export async function generateKycUrl(userId) {
    const externalUserId = userId;
    const levelName = 'prospera-investor-liveness-id-and-email';

    const response = await getWebSDKLink(levelName, externalUserId);
    if (response && response.url) {
        return response.url;
    }

    console.error('generate: Failed to get SDK link', response);
    return null;
}

export async function reGenerate(userId) {
    const externalUserId = userId;
    const levelName = 'prospera-investor-liveness-id-and-email';

    const userData = await checkUserStatus(externalUserId);
    if (!userData) {
        console.error('reGenerate: checkUserStatus failed.');
        return null;
    }

    const applicant = userData?.id || userData?.list?.items?.[0]?.id;
    if (!applicant) {
        console.error(`reGenerate: No applicant found for externalUserId: ${externalUserId}`);
        return null;
    }

    const resetResult = await resetUserProfile(applicant);
    if (!resetResult) {
        console.error('reGenerate: resetUserProfile failed.');
        return null;
    }

    const response = await getWebSDKLink(levelName, externalUserId);
    if (response && response.url) {
        return response.url;
    }

    console.error('reGenerate: Failed to get SDK link', response);
    return null;
}

// tempary used for getApplicantInfo
export async function getApplicantInfo(applicantId) {
    const url = `/resources/applicants/${applicantId}/one`;
    const method = 'GET';
    const headers = createSignature(url, method);

    const res = await fetch(SUMSUB_BASE_URL + url, {
        method,
        headers
    });

    console.log(res);
    const data = await res.json();
    console.log(data);
    if (!res.ok) {
        const err = await res.json();
        throw new Error(JSON.stringify(err));
    }

    
    
    return data;
}
