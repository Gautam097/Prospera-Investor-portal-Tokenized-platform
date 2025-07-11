import { sendEmail } from '../services/email/index.js';
import { createRegistrationEmailOtpTemplate } from '../services/email/templates/index.js';
import { sendError, sendSuccess } from './sendResponse.js';

export function generateOTP(length = 6) {
    return Math.floor(100000 + Math.random() * 900000)
        .toString()
        .slice(0, length);
}

export async function sendOTPByEmail(email, otp, expiresAt) {
    try {
        console.log(`Sending OTP ${otp} to ${email}`);

        const template = await createRegistrationEmailOtpTemplate(otp, expiresAt);

        const result = await sendEmail({
            to: email,
            subject: template.subject,
            textBody: template.textBody,
            htmlBody: template.htmlBody,
        });

        console.log('Email send result:', result);

        return {
            success: result.success,
            messageId: result.messageId,
        };
    } catch (err) {
        console.error('sendOTPByEmail error:', err);
        return {
            success: false,
            error: err,
        };
    }
}
