export async function createRegistrationEmailOtpTemplate(otp, expiresAt) {
    const formattedExpiry = new Date(expiresAt).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });

    const message = `Your One-Time Password (OTP) is ${otp}. It is valid until ${formattedExpiry}.`;

    return {
        subject: 'Your Registration OTP Code',
        textBody: message,
        htmlBody: `
        <!DOCTYPE html>
        <html>
            <head>
                <meta charset="UTF-8" />
                <title>OTP Verification</title>
            </head>
            <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
                <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    <h2 style="color: #2c3e50;">Complete Your Registration</h2>
                    <p style="font-size: 16px; color: #333;">
                        Use the following OTP to verify your email address:
                    </p>
                    <p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
                        ${otp}
                    </p>
                    <p style="font-size: 14px; color: #555;">
                        This OTP is valid until <strong>${formattedExpiry}</strong>.
                        Please do not share it with anyone.
                    </p>
                    <hr style="margin: 30px 0;" />
                    <p style="font-size: 14px; color: #999;">If you did not request this, please ignore this email.</p>
                    <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Team</strong></p>
                </div>
            </body>
        </html>
    `,
    };
}
