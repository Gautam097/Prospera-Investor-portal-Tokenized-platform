import crypto from 'crypto';
import fetch from 'node-fetch';
import dotenv from 'dotenv';
import env from '../../config/env.js';
import prisma from '../../lib/prisma.js';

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

export async function createApplicant(userId) {
    try {
        // 🟩 Step 1: Fetch user data
        const userData = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                email: true,
                phoneNumber: true,
                name: true,
                profile: {
                    select: {
                        sumsubApplicantId: true,
                        dob: true,
                        country: true,
                        state: true,
                    },
                },
            },
        });

        if (!userData) {
            throw new Error(`User with ID ${userId} not found in database.`);
        }

        if (userData.profile?.sumsubApplicantId) {
            return {
                success: true,
                status: 200,
                data: { id: userData.profile.sumsubApplicantId, externalUserId: userId }
            };
        }
        const [firstName, ...lastNameParts] = (userData.name || '').split(' ');
        const lastName = lastNameParts.join(' ') || '-';

        console.log(userData);

        // 🟩 Step 2: Build request payload
        const body = JSON.stringify({
            externalUserId: userId,
            email: userData.email || undefined,
            phone: userData.phone || undefined,
            fixedInfo: {
                firstName: firstName || 'N/A',
                lastName: lastName || '-',
                dob: userData.profile?.dob || undefined, // YYYY-MM-DD
            },
        });

        console.log(body);


        // 🟩 Step 3: Prepare headers
        const url = `/resources/applicants?levelName=${encodeURIComponent(env.SUMSUB.KYC_LEVEL_NAME)}`;
        const method = 'POST';
        const headers = {
            ...createSignature(url, method, body),
            'Content-Type': 'application/json',
        };
        console.log(`${SUMSUB_BASE_URL + url}?levelName=${env.SUMSUB.KYC_LEVEL_NAME}`);

        // 🟩 Step 4: Make API call
        const response = await fetch(SUMSUB_BASE_URL + url, { method, headers, body });

        // Attempt to parse JSON even if not ok
        let data;
        try {
            data = await response.json();
        } catch {
            data = null;
        }

        // 🟥 Step 5: Handle errors cleanly
        if (!response.ok) {
            const errorMessage =
                data?.description ||
                data?.message ||
                `Sumsub API error (status: ${response.status})`;
            console.error('❌ Sumsub createApplicant Error:', {
                status: response.status,
                error: errorMessage,
                details: data,
            });
            return {
                success: false,
                status: response.status,
                error: errorMessage,
                data,
            };
        }

        // 🟩 Step 6: Success
        console.log('✅ Sumsub Applicant Created:', {
            applicantId: data?.id,
            externalUserId: data?.externalUserId,
        });

        return {
            success: true,
            status: response.status,
            data,
        };
    } catch (err) {
        // 🟥 Catch unexpected runtime errors
        console.error('⚠️ createApplicant Internal Error:', err);
        return {
            success: false,
            status: 500,
            error: err.message || 'Internal error while creating applicant',
        };
    }
}

async function getWebSDKLink(levelName, userId) {
    const urlPath = `/resources/sdkIntegrations/levels/${encodeURIComponent(levelName)}/websdkLink?externalUserId=${userId}`;
    const method = 'POST';

    // Body with return URLs
    const body = JSON.stringify({
        successUrl: `${process.env.CLIENT_BASE_URL}/dashboard`,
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

    const result = await createApplicant(userId);
    if (!result.success) {
        console.error('generate: createApplicant failed.', result.error);
        return null;
    }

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

// ******************************************** KYB **************************************************

async function ensureApplicantExists(externalUserId, levelName) {
    const getUrl = `/resources/applicants/-;externalUserId=${externalUserId}`;
    const getHeaders = createSignature(getUrl, "GET");

    const check = await fetch(SUMSUB_BASE_URL + getUrl, {
        method: "GET",
        headers: getHeaders,
    });

    if (check.ok) {
        return await check.json();
    }

    // If not found, create applicant
    const createUrl = `/resources/applicants?levelName=${levelName}`;
    const body = JSON.stringify({
        externalUserId,
        type: "company",
    });

    const createHeaders = {
        ...createSignature(createUrl, "POST", body),
        "Content-Type": "application/json",
    };

    const createRes = await fetch(SUMSUB_BASE_URL + createUrl, {
        method: "POST",
        headers: createHeaders,
        body,
    });

    return await createRes.json();
}

async function getKybWebSDKLink(levelName, externalUserId) {
    const urlPath = `/resources/sdkIntegrations/levels/${levelName}/websdkLink?externalUserId=${externalUserId}`;
    const method = 'POST';

    const body = JSON.stringify({
        ttlInSecs: 1800,
        levelName,
        externalUserId,
        successUrl: `${process.env.CLIENT_BASE_URL}/dashboard`,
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

async function resetKybProfile(companyId) {
    const url = `/resources/applicants/${companyId}/reset`;
    const method = 'POST';
    const headers = createSignature(url, method);

    try {
        const response = await fetch(SUMSUB_BASE_URL + url, { method, headers });
        const data = await response.json();

        if (!response.ok) {
            console.error('resetKybProfile Error:', data);
            return null;
        }

        console.log('Reset KYB Data:', data);
        return data;
    } catch (err) {
        console.error('resetKybProfile Fetch Failed:', err);
        return null;
    }
}

async function checkKybStatus(companyId) {
    const url = `/resources/applicants/-;externalUserId=${companyId}`;
    const method = 'GET';
    const headers = createSignature(url, method);

    try {
        const response = await fetch(SUMSUB_BASE_URL + url, { method, headers });
        const data = await response.json();

        if (!response.ok) {
            console.error('checkKybStatus Error:', data);
            return null;
        }

        console.log('KYB Status Data:', data);
        return data;
    } catch (err) {
        console.error('checkKybStatus Fetch Failed:', err);
        return null;
    }
}

// ---- Generate KYB URL ----
export async function generateKybUrl(companyId) {
    const levelName = env.SUMSUB.KYB_LEVEL_NAME; // <-- replace with your KYB level name from Sumsub
    await ensureApplicantExists(companyId, levelName);

    const response = await getKybWebSDKLink(levelName, companyId);

    if (response && response.url) {
        return response.url;
    }

    console.error('generateKybUrl: Failed to get KYB SDK link', response);
    return null;
}

// ---- Re-generate KYB ----
export async function reGenerateKyb(companyId) {
    const levelName = env.SUMSUB.KYB_LEVEL_NAME; // same KYB level name

    const userData = await checkKybStatus(companyId);
    if (!userData) {
        console.error('reGenerateKyb: checkKybStatus failed.');
        return null;
    }

    const applicant = userData?.id || userData?.list?.items?.[0]?.id;
    if (!applicant) {
        console.error(`reGenerateKyb: No applicant found for externalUserId: ${companyId}`);
        return null;
    }

    const resetResult = await resetKybProfile(applicant);
    if (!resetResult) {
        console.error('reGenerateKyb: resetKybProfile failed.');
        return null;
    }

    const response = await getKybWebSDKLink(levelName, companyId);
    if (response && response.url) {
        return response.url;
    }

    console.error('reGenerateKyb: Failed to get KYB SDK link', response);
    return null;
}

export async function getBeneficiaryAndCompanyApplicants(externalUserId) {
    // Step 1: Fetch Beneficiary Applicant
    const beneficiaryUrlPath = `/resources/applicants/-;externalUserId=${encodeURIComponent(externalUserId)}/one`;
    const beneficiaryHeaders = {
        ...createSignature(beneficiaryUrlPath, 'GET'),
        Accept: 'application/json',
    };

    try {
        const beneficiaryResponse = await fetch(SUMSUB_BASE_URL + beneficiaryUrlPath, {
            method: 'GET',
            headers: beneficiaryHeaders,
        });

        const beneficiaryData = await beneficiaryResponse.json();

        if (!beneficiaryResponse.ok) {
            console.error('❌ Sumsub Beneficiary Fetch Error:', beneficiaryData);
            throw new Error(`Sumsub Error: ${beneficiaryResponse.status} ${JSON.stringify(beneficiaryData)}`);
        }

        console.log('✅ Retrieved Beneficiary from Sumsub:', beneficiaryData);

        // Step 2: Extract company applicantId (if exists)
        const companyApplicantId = beneficiaryData?.memberOf?.[0]?.applicantId;
        if (!companyApplicantId) {
            console.warn('⚠️ No company applicant found in memberOf for this beneficiary.');
            return { beneficiary: beneficiaryData, company: null };
        }

        // Step 3: Fetch Company Applicant
        const companyUrlPath = `/resources/applicants/${companyApplicantId}/one`;
        const companyHeaders = {
            ...createSignature(companyUrlPath, 'GET'),
            Accept: 'application/json',
        };

        const companyResponse = await fetch(SUMSUB_BASE_URL + companyUrlPath, {
            method: 'GET',
            headers: companyHeaders,
        });

        const companyData = await companyResponse.json();

        if (!companyResponse.ok) {
            console.error('❌ Sumsub Company Fetch Error:', companyData);
            throw new Error(`Sumsub Error: ${companyResponse.status} ${JSON.stringify(companyData)}`);
        }

        console.log('🏢 Retrieved Company Applicant from Sumsub:', companyData);

        // Step 4: Return both
        return {
            beneficiary: beneficiaryData,
            company: companyData,
        };

    } catch (error) {
        console.error('❌ getBeneficiaryAndCompanyApplicants Error:', error.message);
        throw error;
    }
}
