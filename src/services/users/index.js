import prisma from "../../lib/prisma.js";
import { getTimezone } from "../../utils/index.js";
import { generateOTP, sendOTPByEmail } from "../../utils/otp.js";
import { sendError } from "../../utils/sendResponse.js";

export async function resendOtpHelper(
    { email, phoneNumber, purpose },
    req,
    res,
    throttleSeconds = 30,
    expiryMinutes = 5
) {
    try {
        if (!email?.trim()) {
            return sendError(res, "Missing Email", "Email is required", 400);
        }

        // Check existing OTP to throttle requests
        const existingOtp = await prisma.userOtp.findFirst({
            where: { email, phoneNumber, purpose },
            orderBy: { createdAt: "desc" },
        });

        if (
            existingOtp &&
            new Date(existingOtp.createdAt).getTime() >
                Date.now() - throttleSeconds * 1000
        ) {
            return sendError(
                res,
                "OTP already sent recently",
                `Please wait ${throttleSeconds} seconds before resending.`,
                429
            );
        }

        // Generate OTP
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

        // Send Email OTP
        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(
            email,
            otp,
            expiresAt,
            purpose,
            timezone
        );

        if (!resultEmail.success) {
            return sendError(
                res,
                "Failed to send Email OTP",
                "Email Error",
                500
            );
        }

        // Upsert OTP in DB
        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: { email, phoneNumber, purpose },
            },
            update: { code: otp, expiresAt, createdAt: new Date() },
            create: { email, phoneNumber, code: otp, expiresAt, purpose },
        });

        return { success: true, message: "OTP resent successfully" };
    } catch (err) {
        return sendError(res, err.message, "Failed to resend OTP", 500);
    }
}
