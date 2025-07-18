import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { compareHashedToken, hashToken } from '../../utils/auth.utils.js';
import { generateOTP, sendOTPByEmail, sendOTPBySms } from '../../utils/otp.js';

/**
 * @swagger
 * /users/password/reset/initiate:
 *   post:
 *     tags:
 *       - users
 *     summary: Initiate password reset after validating old password
 *     description: >
 *       Authenticated user can request to reset their password by providing their old and new password.  
 *       An OTP will be sent to their email/phone to confirm the change.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - oldPassword
 *               - newPassword
 *             properties:
 *               oldPassword:
 *                 type: string
 *                 example: oldPass@123
 *               newPassword:
 *                 type: string
 *                 example: newStrongPass@456
 *     responses:
 *       200:
 *         description: OTP sent to verify password reset
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   nullable: true
 *                   example: null
 *                 message:
 *                   type: string
 *                   example: OTP sent to your email/phone number for password reset.
 *       400:
 *         description: Missing required fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Invalid old password or unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error while initiating password reset
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function resetPassword(req, res) {
    try {
        const { userId } = req.user;
        const { oldPassword, newPassword } = req.body;

        if (!oldPassword || !newPassword) {
            return sendError(res, 'Missing fields', 'Old and new password are required', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const isMatch = await compareHashedToken(oldPassword, user.password);
        if (!isMatch) {
            return sendError(res, 'Invalid password', 'Old password is incorrect', 401);
        }

        const hashedNewPassword = await hashToken(newPassword);

        await prisma.passwordChangeRequest.upsert({
            where: {
                userId: user.id,
            },
            update: {
                newPassword: hashedNewPassword,
                createdAt: new Date(),
            },
            create: {
                userId: user.id,
                newPassword: hashedNewPassword,
            },
        });

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'PASSWORD_RESET');
        const resultSms = await sendOTPBySms(user.phoneNumber, otp, expiresAt, 'PASSWORD_RESET');

        if (!resultEmail.success && !resultSms.success) {
            return sendError(res, 'Failed to send OTP', 'Email/SMS Error', 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'PASSWORD_RESET',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'PASSWORD_RESET',
            },
        });

        return sendSuccess(res, null, 'OTP sent to your email/phone number for password reset.');
    } catch (error) {
        logger.error('resetPassword error:', error);
        return sendError(res, error.message, 'Password reset failed', 500);
    }
}

/**
 * @swagger
 * /users/password/reset/verify:
 *   post:
 *     tags:
 *       - users
 *     summary: Verify OTP and update password
 *     description: >
 *       Verifies the OTP sent to the user for password reset and updates the password using the one stored in the pending password change request.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - otp
 *             properties:
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Password has been successfully updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Password has been successfully updated
 *       400:
 *         description: Missing fields or password change request not found
 *       401:
 *         description: Unauthorized or OTP invalid/expired
 *       500:
 *         description: Failed to update password
 */
export async function verifyOtpAndUpdatePassword(req, res) {
    try {
        const { userId } = req.user;
        const { otp } = req.body;

        if (!otp || typeof otp !== 'string') {
            return sendError(res, 'Missing fields', 'OTP is required', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                code: otp,
                purpose: 'PASSWORD_RESET',
            },
        });

        if (!otpRecord) {
            return sendError(res, 'Invalid OTP', 'Unauthorized', 401);
        }

        if (new Date(otpRecord.expiresAt).getTime() < Date.now()) {
            await prisma.userOtp.delete({ where: { id: otpRecord.id } });
            return sendError(res, 'OTP Expired', 'Please request a new OTP.', 401);
        }

        const passwordRequest = await prisma.passwordChangeRequest.findUnique({
            where: { userId: user.id },
        });

        if (!passwordRequest) {
            return sendError(res, 'No password change request found', 'Bad Request', 400);
        }

        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: passwordRequest.newPassword,
                updatedAt: new Date(),
            },
        });

        await prisma.userOtp.delete({
            where: {
                email_phone_purpose_unique: {
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'PASSWORD_RESET',
                },
            },
        });

        await prisma.passwordChangeRequest.delete({
            where: { userId: user.id },
        });

        return sendSuccess(res, 'Password has been successfully updated');
    } catch (error) {
        logger.error('verifyOtpAndUpdatePassword error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to update password', 500);
    }
}
