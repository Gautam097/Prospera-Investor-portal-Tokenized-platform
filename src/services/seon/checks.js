import env from "../../config/env.js";
import { getSafeIp } from "../../validators/index.js";
import { createTicket, getOrCreateDepartment } from "../zoho/contacts.js";
import SeonService from "./service.js";

const seon = new SeonService(env.SEON_API_KEY);

export async function checkFraud({ email, phone, ip, zohoAccountId }) {
    const safeIp = ip && ip !== "::1" ? ip : "8.8.8.8";

    try {
        const result = await seon.checkFraud({
            email: email || null,
            phone_number: phone || null,
            ip: safeIp
        });

        if (!result.success) {
            throw new Error("Seon Fraud Check Failed!");
        }

        const fraudScore = result?.data?.fraud_score || 0;

        if (fraudScore === null) {
            throw {
                status: 500,
                message: "Fraud score not returned from SEON"
            };
        }

        if (fraudScore <= 20) {
            // ✅ Safe, allow user to continue
            return { success: true, action: "continue", fraudScore, result };
        } else if (fraudScore > 20 && fraudScore <= 50) {
            // ⚠️ Medium risk, allow but create ticket
            // await createSeonVerificationTicket({
            //     email,
            //     phone,
            //     ip: safeIp,
            //     fraudScore,
            //     zohoAccountId
            // });

            return { success: true, action: "need_review", fraudScore, result };
        } else {
            // 🚫 High risk, block user
            return {
                success: false,
                action: "blocked",
                fraudScore,
                result,
                message: "High fraud score. Access denied."
            };
        }
    } catch (err) {
        throw {
            status: err.status || 500,
            message: "SEON Fraud API failed",
            error: err.message
        };
    }
}

// Example stub for ticket creation (integrate with your Zoho/CRM/helpdesk)
async function createSeonVerificationTicket({ email, phone, ip, fraudScore, zohoAccountId }) {
    console.log("Creating SEON verification ticket:", {
        email,
        phone,
        ip,
        fraudScore
    });

    const departmentId = await getOrCreateDepartment("Tech Support", "Handles technical issues");

    console.log(departmentId);

    // TODO: integrate with Zoho Desk or internal ticket system
    await createTicket({
        subject: "User Registeration Seon Score required review",
        contactId: zohoAccountId,
        departmentId: env.ZOHO_DEPRTS.SEON_REGISTER_DEPRT || departmentId,
        description: `User Regiatration score is ${fraudScore} review the user score.`,
    })
}


export async function checkTranscationOnSeon(data) {
    try {
        console.log("Checking transaction on SEON:", data);

        const result = await seon.checkFraud({
            action_type: data.action_type || "withdrawal",
            email: data.email || null,
            user_fullname: data.user_fullname || null,
            phone_number: data.phone_number || null,
            ip: data.ip || null,
            transaction_id: data.transaction_id || null,
            user_bank_account: data.user_bank_account || null,
            user_bank_name: data.user_bank_name || null,
            payment_mode: data.payment_mode || null,
            transaction_type: data.transaction_type || null,
            transaction_amount: data.transaction_amount || null,
            transaction_currency: data.transaction_currency || null,
            billing_country: data.billing_country || null,
        });

        return result;
    } catch (error) {

    }
}

export async function RegistrationChecks(data, req) {
    try {
        const ip = getSafeIp(req);

        // 1. Resolve country code
        let countryCode = null;

        if (data.userCountry) {
            const country = await prisma.country.findFirst({
                where: {
                    name: { equals: data.userCountry, mode: "insensitive" }
                },
                select: { code: true }
            });

            countryCode = country?.code || null;
        }

        // 2. Build optimized payload (no runtime mutation)
        const payload = {
            config: {
                ip: { include: "flags,history,id", version: "v1" },
                email: { version: "v3" },
                phone: { version: "v2" },
                aml: {
                    version: "v1",
                    sources: {
                        pep_enabled: true,
                        sanction_enabled: true,
                        crimelist_enabled: true,
                        watchlist_enabled: true
                    },
                    fuzzy_enabled: true,
                    monitoring_required: true
                },
                ip_api: true,
                aml_api: true,
                email_api: true,
                phone_api: true,
                response_fields: "id,state,fraud_score,ip_details,email_details,phone_details,bin_details,version,applied_rules,device_details,calculation_time,seon_id,blackbox_score,aml_details",
                device_fingerprinting: true
            },

            ip: ip,
            action_type: "account_register",
            email: data.email || "",
            email_domain: data.emailDomain || "",
            phone_number: data.phoneNumber || "",
            password_hash: data.passwordHash || "",

            session: data.session || "",
            user_fullname: data.userFullname || "",
            user_dob: data.userDob || "",
            user_id: data.userId || "",
            user_name: data.username || "",
            user_city: data.userCity || "",
            user_zip: data.userZip || "",
            user_street: data.userStreet || "",

            ...(countryCode && { user_country: countryCode })
        };
        console.log(payload);

        return await seon.checkFraud(payload);

    } catch (error) {
        console.error("SEON Registration Check Error:", error);
        throw error;
    }
}

export async function LoginChecks(data, req) {
    try {
        // 1. Safe IP extraction
        const ip = getSafeIp(req);

        // 2. Build Login Payload
        const payload = {
            config: {
                ip: {
                    include: "flags,history,id",
                    version: "v1"
                },
                email: { version: "v3" },
                phone: { version: "v2" },

                ip_api: true,
                email_api: false,
                phone_api: false,
                device_fingerprinting: true
            },
            action_type: "account_login",

            // Credentials
            ip,
            email: data.email || "",
            email_domain: data.emailDomain || "",
            password_hash: data.passwordHash || "",
            phone_number: data.phoneNumber || "",
            session: data.session || "",

            // User info
            user_fullname: data.userFullname || "",
            user_dob: data.userDob || "",
            user_id: data.userId || "",
            user_name: data.username || "",
        };

        console.log("SEON Login Payload →", payload);

        // 3. Send to SEON
        return await seon.checkFraud(payload);

    } catch (error) {
        console.error("SEON Login Check Error:", error);
        throw error;
    }
}

export async function EditChecks(data, req) {
    try {
        // 1. Safe IP extraction
        const ip = getSafeIp(req);

        // 2. Build Login Payload
        const payload = {
            config: {
                ip: {
                    include: "flags,history,id",
                    version: "v1"
                },
                email: { version: "v3" },
                phone: { version: "v2" },

                ip_api: true,
                email_api: false,
                phone_api: false,
                device_fingerprinting: true
            },
            action_type: "account_edit",

            // Credentials
            ip,
            email: data.email || "",
            email_domain: data.emailDomain || "",
            password_hash: data.passwordHash || "",
            phone_number: data.phoneNumber || "",
            session: data.session || "",

            // User info
            user_fullname: data.userFullname || "",
            user_dob: data.userDob || "",
            user_id: data.userId || "",
            user_name: data.username || "",
        };

        console.log("SEON Login Payload →", payload);

        // 3. Send to SEON
        return await seon.checkFraud(payload);
    } catch (error) {
        console.error("SEON Login Check Error:", error);
        throw error;
    }
}