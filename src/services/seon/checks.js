import env from "../../config/env.js";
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