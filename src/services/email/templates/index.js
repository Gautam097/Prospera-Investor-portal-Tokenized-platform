import { convertUTCToTimezone } from "../../../utils/index.js";

export async function createRegistrationEmailOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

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

export async function createLoginOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `Your Login OTP is ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Your Login OTP Code',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>Login OTP</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Login Verification</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to complete your login:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
						${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>.
						Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">If you did not request this login, please secure your account.</p>
					<p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Team</strong></p>
				</div>
			</body>
		</html>
		`,
	};
}

export async function createForgotPasswordOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `Your OTP to reset your password is ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Reset Password OTP Code',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>Password Reset OTP</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Reset Your Password</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to reset your password:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
						${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>.
						Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">If you did not request a password reset, please ignore this email.</p>
					<p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Team</strong></p>
				</div>
			</body>
		</html>
		`,
	};
}

export async function createPasswordResetOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to reset your password. Confirm the change using the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Confirm Your Password Reset OTP',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>Password Reset Confirmation</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Confirm Password Change</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to confirm your password change:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
						${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>.
						Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">If you did not initiate this password reset, your current password is still safe.</p>
					<p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Team</strong></p>
				</div>
			</body>
		</html>
		`,
	};
}

export async function createMfaUpdateOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to reset your MFA Device. Confirm the change using the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Confirm Your MFA Device Reset OTP',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>MFA Device Reset Confirmation</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Confirm MFA Device Change</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to confirm your MFA device change:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
						${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>.
						Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">If you did not initiate this MFA Device reset, your current MFA Device is still safe.</p>
					<p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Team</strong></p>
				</div>
			</body>
		</html>
		`,
	};
}

export async function createNewEmailOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to change your registered email address. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your New Email Address',
		textBody: message,
		htmlBody: `
        <!DOCTYPE html>
        <html>
            <head>
                <meta charset="UTF-8" />
                <title>Verify New Email</title>
            </head>
            <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
                <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    <h2 style="color: #2c3e50;">Verify Your New Email Address</h2>
                    <p style="font-size: 16px; color: #333;">
                        Use the following OTP to verify your new email address:
                    </p>
                    <p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
                        ${otp}
                    </p>
                    <p style="font-size: 14px; color: #555;">
                        This OTP is valid until <strong>${formattedExpiry}</strong>.
                        Please do not share it with anyone.
                    </p>
                    <hr style="margin: 30px 0;" />
                    <p style="font-size: 14px; color: #999;">If you did not request an email change, please ignore this message.</p>
                    <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
                </div>
            </body>
        </html>
        `,
	};
}

export async function createEmailChangeNotificationTemplate(oldEmail, newEmail) {
	const subject = 'Your Prospera Email Address Has Been Changed';
	const textBody = `Your Prospera account email was changed from ${oldEmail} to ${newEmail}. If this wasn't you, contact support immediately.`;
	const htmlBody = `
    <!DOCTYPE html>
    <html>
        <head>
            <meta charset="UTF-8" />
            <title>Email Change Notification</title>
        </head>
        <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
            <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                <h2 style="color: #c0392b;">Email Address Changed</h2>
                <p style="font-size: 16px; color: #333;">
                    Your Prospera account email has been changed.
                </p>
                <p style="font-size: 16px; color: #333;">
                    Previous Email: <strong>${oldEmail}</strong><br/>
                    New Email: <strong>${newEmail}</strong>
                </p>
                <p style="font-size: 14px; color: #555;">
                    If this change was not made by you, please contact our support team immediately to secure your account.
                </p>
                <hr style="margin: 30px 0;" />
                <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
            </div>
        </body>
    </html>
    `;

	return { subject, textBody, htmlBody };
}

export async function createCryptoWithdrawalOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested a crypto withdrawal. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your Crypto Withdrawal',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>Verify Crypto Withdrawal</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Verify Your Crypto Withdrawal</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to confirm your withdrawal:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
					${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>. Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">
						If you did not request this withdrawal, please ignore this message or contact support immediately.
					</p>
					<p style="font-size: 14px; margin-top: 30px;">
						Best regards,<br />
					<strong>The Prospera Team</strong>
					</p>
				</div>
			</body>
		</html>`,
	};
}

export async function createFiatWithdrawalOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested a fiat withdrawal. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your Fiat Withdrawal',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>Verify Fiat Withdrawal</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Verify Your Fiat Withdrawal</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to confirm your withdrawal:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #28a745; margin: 20px 0;">
						${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>. Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">
						If you did not request this withdrawal, please ignore this message or contact support immediately.
					</p>
					<p style="font-size: 14px; margin-top: 30px;">
						Best regards,<br />
						<strong>The Prospera Team</strong>
					</p>
				</div>
			</body>
		</html>`,
	};
}

export async function createPurchaseNotificationTemplate(userEmail, purchaseDetails) {
	const { amountToken, totalCost, paymentMethod, transactionId, date } = purchaseDetails;

	const subject = `You’ve Purchased ${amountToken} PUSD Token`;

	const textBody = `Hello,

You have successfully purchased ${amountToken} PUSD token(s) using ${paymentMethod}. 

Transaction ID: ${transactionId}
Total Cost: ${totalCost} USD
Date: ${date}

If you did not make this transaction, please contact our support immediately.

Thank you for using Prospera!`;

	const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8" />
        <title>Purchase Confirmation</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
        <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <h2 style="color: #27ae60;">Purchase Confirmation</h2>
            <p style="font-size: 16px; color: #333;">
                Hello <strong>${userEmail}</strong>,
            </p>
            <p style="font-size: 16px; color: #333;">
                You have successfully purchased <strong>${amountToken}</strong> PUSD token(s) using <strong>${paymentMethod}</strong>.
            </p>
            <p style="font-size: 16px; color: #333;">
                Transaction ID: <strong>${transactionId}</strong><br/>
                Total Cost: <strong>${totalCost} USD</strong><br/>
                Date: <strong>${date}</strong>
            </p>
            <p style="font-size: 14px; color: #555;">
                If you did not make this transaction, please contact our support immediately to secure your account.
            </p>
            <hr style="margin: 30px 0;" />
            <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
        </div>
    </body>
    </html>
    `;

	return { subject, textBody, htmlBody };
}

export async function createFiatPurchaseNotificationTemplate(userEmail, purchaseDetails) {
	const { amountToken, totalCost, paymentMethod, referenceId, date } = purchaseDetails;

	const subject = `You’ve Purchased ${amountToken} PUSD Token`;

	const textBody = `Hello,

You have successfully purchased ${amountToken} PUSD token(s) using ${paymentMethod}. 

Reference ID: ${referenceId}
Total Cost: ${totalCost} USD
Date: ${date}

If you did not make this transaction, please contact our support immediately.

Thank you for using Prospera!`;

	const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8" />
        <title>Purchase Confirmation</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
        <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <h2 style="color: #27ae60;">Purchase Confirmation</h2>
            <p style="font-size: 16px; color: #333;">
                Hello <strong>${userEmail}</strong>,
            </p>
            <p style="font-size: 16px; color: #333;">
                You have successfully purchased <strong>${amountToken}</strong> PUSD token(s) using <strong>${paymentMethod}</strong>.
            </p>
            <p style="font-size: 16px; color: #333;">
                Reference ID: <strong>${referenceId}</strong><br/>
                Total Cost: <strong>${totalCost} USD</strong><br/>
                Date: <strong>${date}</strong>
            </p>
            <p style="font-size: 14px; color: #555;">
                If you did not make this transaction, please contact our support immediately to secure your account.
            </p>
            <hr style="margin: 30px 0;" />
            <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
        </div>
    </body>
    </html>
    `;

	return { subject, textBody, htmlBody };
}

export async function createEarlyWithdrawalTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to proceed with an early withdrawal. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your Early Withdrawal',
		textBody: message,
		htmlBody: `
        <!DOCTYPE html>
        <html>
            <head>
                <meta charset="UTF-8" />
                <title>Verify Early Withdrawal</title>
            </head>
            <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
                <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    <h2 style="color: #2c3e50;">Verify Your Early Withdrawal</h2>
                    <p style="font-size: 16px; color: #333;">
                        Use the following OTP to confirm your early withdrawal request:
                    </p>
                    <p style="font-size: 28px; font-weight: bold; color: #28a745; margin: 20px 0;">
                        ${otp}
                    </p>
                    <p style="font-size: 14px; color: #555;">
                        This OTP is valid until <strong>${formattedExpiry}</strong>. Please do not share it with anyone.
                    </p>
                    <hr style="margin: 30px 0;" />
                    <p style="font-size: 14px; color: #999;">
                        If you did not request this early withdrawal, please ignore this message or contact support immediately.
                    </p>
                    <p style="font-size: 14px; margin-top: 30px;">
                        Best regards,<br />
                        <strong>The Prospera Team</strong>
                    </p>
                </div>
            </body>
        </html>`,
	};
}

export async function createZohoContactCreatedTemplate(name, contactDetails) {
	const {
		id,
		email,
		phone,
	} = contactDetails;

	const subject = `Your Zoho Contact Has Been Created`;

	const textBody = `Hello ${name},

Your contact has been successfully created in our support system.

Contact ID: ${id}
Email: ${email}
Phone: ${phone || "N/A"}

If you need further assistance, simply reply to this email.

Thank you,
The Prospera Team
`;

	const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8" />
        <title>Zoho Contact Created</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
        <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <h2 style="color: #2c3e50;">Zoho Contact Created</h2>
            <p style="font-size: 16px; color: #333;">
                Hello <strong>${name}</strong>,
            </p>
            <p style="font-size: 16px; color: #333;">
                Your contact has been successfully created in our support system.
            </p>
            <p style="font-size: 16px; color: #333;">
                <strong>Contact ID:</strong> ${id}<br/>
                <strong>Email:</strong> ${email}<br/>
                <strong>Phone:</strong> ${phone || "N/A"}<br/>
            </p>
            <p style="font-size: 14px; color: #555;">
                If you need further assistance, simply reply to this email and our team will be happy to help.
            </p>
            <hr style="margin: 30px 0;" />
            <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
        </div>
    </body>
    </html>
    `;

	// TODO: actually send via your email service here
	return { subject, textBody, htmlBody };
}
