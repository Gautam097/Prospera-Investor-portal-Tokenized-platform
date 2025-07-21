import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { compareHashedToken, hashToken } from '../../utils/auth.utils.js';
import { generateOTP, sendOTPByEmail, sendOTPBySms } from '../../utils/otp.js';
import redis from '../../utils/redisClient.js';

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

        return sendSuccess(res, null, 'Password has been successfully updated');
    } catch (error) {
        logger.error('verifyOtpAndUpdatePassword error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to update password', 500);
    }
}

/**
 * @swagger
 * /users:
 *   get:
 *     summary: Get authenticated user's profile
 *     description: Retrieves user data excluding sensitive fields like password, MFA secret, and refresh tokens.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User profile fetched successfully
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
 *                   properties:
 *                     id:
 *                       type: string
 *                     email:
 *                       type: string
 *                     name:
 *                       type: string
 *                     phoneNumber:
 *                       type: string
 *                     profile:
 *                       type: object
 *                       properties:
 *                         dob:
 *                           type: string
 *                           format: date
 *                         address:
 *                           type: string
 *                         city:
 *                           type: string
 *                         state:
 *                           type: string
 *                         zipCode:
 *                           type: string
 *                 message:
 *                   type: string
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: User not found
 *       500:
 *         description: Internal Server Error
 */
export async function getUser(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                profile: true,
            },
        });

        if (!user) {
            return sendError(res, 'Not Found', 'User not found', 404);
        }

        const {
            password,
            role,
            mfaSecret,
            refreshToken,
            refreshTokenExp,
            profile,
            ...safeUser
        } = user;

        const { sumsubApplicantId, kycStartedAt, ...safeProfile } = profile || {};

        safeUser.profile = safeProfile;

        return sendSuccess(res, safeUser, 'User fetched successfully');
    } catch (error) {
        logger.error('getUser error:', error);
        return sendError(
            res,
            error.message || 'Internal Server Error',
            'Failed to fetch user data',
            500
        );
    }
}

/**
 * @swagger
 * /users/update/personal-info:
 *   put:
 *     summary: Update authenticated user's personal info
 *     description: Updates name and profile fields (dob, address, city, state, zip code) for the current user.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: "John Doe"
 *               dob:
 *                 type: string
 *                 format: date
 *                 example: "1990-01-01"
 *               address:
 *                 type: string
 *                 example: "123 Main St"
 *               city:
 *                 type: string
 *                 example: "San Francisco"
 *               state:
 *                 type: string
 *                 example: "CA"
 *               zipCode:
 *                 type: string
 *                 example: "94105"
 *     responses:
 *       200:
 *         description: Personal info updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: string
 *                   nullable: true
 *                   example: null
 *                 message:
 *                   type: string
 *                   example: Personal information updated successfully
 *       400:
 *         description: No valid data provided
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Failed to update personal info
 */
export async function updateUserPersonalInfo(req, res) {
    try {
        const { userId } = req.user;
        const { name, dob, address, city, state, zipCode } = req.body;

        if (!name && !dob && !address && !city && !state && !zipCode) {
            return sendError(res, 'No valid data provided', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });

        await prisma.user.update({
            where: { id: userId },
            data: {
                name: name ?? user.name,
            },
        });

        await prisma.userProfile.update({
            where: { userId },
            data: {
                dob: dob ? new Date(dob) : user.profile.dob,
                address: address ?? user.profile.address,
                city: city ?? user.profile.city,
                state: state ?? user.profile.state,
                zipCode: zipCode ?? user.profile.zipCode,
            },
        });

        return sendSuccess(res, null, 'Personal information updated successfully');
    } catch (error) {
        logger.error('updateUserPersonalInfo error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to update personal info', 500);
    }
}

export async function updateUserMfa(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const mfaSecret = speakeasy.generateSecret({
            name: `Prospera Investor Portal: ${user.email}`,
            issuer: 'Prospera Investor Portal',
        });

        const qrCode = await qrcode.toDataURL(mfaSecret.otpauth_url);

        // Store temp secret in Redis for 10 minutes
        await redis.setex(`user:${userId}:mfa:temp`, 600, mfaSecret.base32);

        return sendSuccess(res, { qrCode }, 'Scan this QR code using your Authenticator app');
    } catch (error) {
        logger.error('updateUserMfa error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to update mfa info', 500);
    }
}

export async function verifyAndSaveMfa(req, res) {
    try {
        const { userId } = req.user;
        const { token } = req.body;

        if (!token) {
            return sendError(res, 'Missing Token', 'MFA token is required', 400);
        }

        const tempSecret = await redis.get(`user:${userId}:mfa:temp`);
        if (!tempSecret) {
            return sendError(res, 'Session expired', 'MFA secret not found or expired', 400);
        }

        const isVerified = speakeasy.totp.verify({
            secret: tempSecret,
            encoding: 'base32',
            token,
            window: 1,
        });

        if (!isVerified) {
            return sendError(res, 'Invalid code', 'MFA token verification failed', 400);
        }

        await prisma.user.update({
            where: { id: userId },
            data: { mfaSecret: tempSecret },
        });

        await redis.del(`user:${userId}:mfa:temp`);

        return sendSuccess(res, null, 'MFA updated successfully.');
    } catch (error) {
        logger.error('verifyAndSaveMfa error:', error);
        return sendError(res, 'Server error', 'Failed to verify MFA', 500);
    }
}
