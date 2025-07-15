import { sendEmail } from '../services/email/index.js';
import { createForgotPasswordOtpTemplate, createLoginOtpTemplate, createRegistrationEmailOtpTemplate } from '../services/email/templates/index.js';

export function generateOTP(length = 6) {
    return Math.floor(100000 + Math.random() * 900000)
        .toString()
        .slice(0, length);
}

export async function sendOTPByEmail(email, otp, expiresAt, purpose = 'REGISTER') {
    try {
        console.log(`Sending OTP ${otp} to ${email} for ${purpose}`);

        let template;

        switch (purpose) {
            case 'LOGIN':
                template = await createLoginOtpTemplate(otp, expiresAt);
                break;
            case 'PASSWORD_RESET':
                template = await createForgotPasswordOtpTemplate(otp, expiresAt);
                break;
            case 'REGISTER':
            default:
                template = await createRegistrationEmailOtpTemplate(otp, expiresAt);
                break;
        }

        const result = await sendEmail({
            to: email,
            subject: template.subject,
            textBody: template.textBody,
            htmlBody: template.htmlBody,
        });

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
