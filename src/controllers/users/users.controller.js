import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import { compareHashedToken, hashToken } from '../../utils/auth.utils.js';
import { generateOTP, sendOTPByEmail, sendOTPBySms } from '../../utils/otp.js';
// import redis from '../../utils/redisClient.js';
import { validateEmail } from '../../validators/index.js';
import { createEmailChangeNotificationTemplate } from '../../services/email/templates/index.js';
import { sendEmail } from '../../services/email/index.js';
import pkg from 'phone';
import { sendMessage } from '../../services/twilio/twilio.js';
import { getTimezone } from '../../utils/index.js';
import env from '../../config/env.js';
import { Decimal } from '@prisma/client/runtime/library';
import { getCryptoExchangeRate, getExchangeRate, getProsperaTokenprice } from '../../models/wallet.models.js';
import { resendOtpHelper } from '../../services/users/index.js';
import api from '../../services/zoho/client.js';
import { checkTranscationOnSeon, EditChecks } from '../../services/seon/checks.js';
const phone = pkg.default;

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

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'PASSWORD_RESET', timezone);
        const resultSms = await sendOTPBySms(user.phoneNumber, otp, expiresAt, 'PASSWORD_RESET', timezone);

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
 * /users/password/reset/resend-otp:
 *   post:
 *     summary: Resend OTP for password reset
 *     description: Resends an OTP to the user's registered email and/or phone number for the purpose of resetting their account password.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       description: No request body required. OTP is sent to the authenticated user's registered email/phone.
 *     responses:
 *       200:
 *         description: OTP resent successfully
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
 *                   example: "OTP has been resent to your registered email/phone."
 *       401:
 *         description: Unauthorized (user not found or not authenticated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "User not found"
 *       500:
 *         description: Server error while resending OTP
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Failed to resend Email OTP"
 */
export async function resendotpForResetPassword(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        const result = await resendOtpHelper(
            {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: "PASSWORD_RESET",
            },
            req,
            res
        );

        if (!result?.success) return; // helper already sent error response
        return sendSuccess(res, null, result.message);
    } catch (err) {
        return sendError(res, err.message, "Failed to resend Email OTP", 500);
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
 *                         country:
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
                preferredCurrency: true,
                onboardingQuestionnaire: true,
            },
        });

        if (!user) {
            return sendError(res, 'Not Found', 'User not found', 404);
        }

        const {
            password,
            roleId,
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
 *     description: Updates name and profile fields (dob, address, country, state, zip code) for the current user.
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
 *               country:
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
        const { name, dob, address, country, state, zipCode } = req.body;

        if (!name && !dob && !address && !country && !state && !zipCode) {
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
                country: country ?? user.profile.country,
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

/**
 * @swagger
 * /users/update/mfa/init:
 *   put:
 *     summary: Send OTP for MFA setup or update
 *     description: Sends a time-limited OTP to the authenticated user's email for MFA verification.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: OTP sent successfully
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
 *                   example: OTP sent to your email.
 *       401:
 *         description: Unauthorized - User not found or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: User not found
 *       500:
 *         description: Internal Server Error - Email not sent or unexpected issue
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Failed to send MFA otp
 */
export async function sendMfaOtp(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        // Delete existing MFA_UPDATE OTPs
        await prisma.userOtp.deleteMany({
            where: {
                email: user.email,
                purpose: 'MFA_UPDATE',
            },
        });

        // Save new OTP
        await prisma.userOtp.create({
            data: {
                email: user.email,
                phoneNumber: user.phoneNumber ?? null,
                code: otp,
                purpose: 'MFA_UPDATE',
                expiresAt,
                secret: ''
            },
        });

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(user.email, otp, expiresAt, 'MFA_UPDATE', timezone);

        if (!resultEmail.success) {
            return sendError(res, 'Failed to send OTP', 'Email Error', 500);
        }

        return sendSuccess(res, null, 'OTP sent to your email.');
    } catch (error) {
        logger.error('sendMfaOtp error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to send MFA otp', 500);
    }
}

/**
 * @swagger
 * /users/update/mfa/resend-otp:
 *   post:
 *     summary: Resend OTP for MFA reset
 *     description: Resends an OTP to the user's registered email and/or phone number for the purpose of resetting MFA (Multi-Factor Authentication).
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       description: No body required, OTP is sent to the authenticated user's email/phone.
 *     responses:
 *       200:
 *         description: OTP resent successfully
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
 *                   example: "OTP has been resent to your registered email/phone."
 *       401:
 *         description: Unauthorized (user not found or not authenticated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "User not found"
 *       500:
 *         description: Server error while resending OTP
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Failed to resend Email OTP"
 */
export async function resendotpForResetMfa(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        const result = await resendOtpHelper(
            {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: "MFA_UPDATE",
            },
            req,
            res
        );

        if (!result?.success) return; // helper already sent error response
        return sendSuccess(res, null, result.message);
    } catch (err) {
        return sendError(res, err.message, "Failed to resend Email OTP", 500);
    }
}

/**
 * @swagger
 * /users/update/mfa/verify-otp:
 *   put:
 *     summary: Initiate MFA secret and return QR code
 *     description: |
 *       Verifies OTP sent to user's email and returns a QR code for configuring an MFA app (e.g. Google Authenticator).
 *       The secret used to generate the QR code is temporarily stored in Redis and will expire in 10 minutes.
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
 *             required:
 *               - otp
 *             properties:
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: QR code generated for MFA setup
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
 *                     qrCode:
 *                       type: string
 *                       format: uri
 *                       example: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
 *                 message:
 *                   type: string
 *                   example: Scan this QR code using your Authenticator app
 *       400:
 *         description: Invalid OTP or request
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: OTP is incorrect or expired
 *       401:
 *         description: Unauthorized - User not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: User not found
 *       500:
 *         description: Server error - Failed to update MFA info
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Failed to update mfa info
 */
export async function updateUserMfa(req, res) {
    try {
        const { userId } = req.user;
        const { otp } = req.body;

        if (!otp) {
            return sendError(res, 'OTP is required', 'Invalid Request', 400);
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const otpEntry = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                purpose: 'MFA_UPDATE',
                expiresAt: { gt: new Date() },
            },
        });

        if (!otpEntry || otpEntry.code !== otp) {
            return sendError(res, 'Invalid or expired OTP', 'OTP verification failed', 400);
        }

        const mfaSecret = speakeasy.generateSecret({
            name: `Prospera Investor Portal: ${user.email}`,
            issuer: 'Prospera Investor Portal',
        });

        const qrCode = await qrcode.toDataURL(mfaSecret.otpauth_url);

        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
        await prisma.userOtp.update({
            where: { id: otpEntry.id },
            data: {
                secret: mfaSecret.base32,
                code: '', // Invalidate the OTP now
                expiresAt: expiresAt,
            },
        });

        return sendSuccess(res, { qrCode }, 'Scan this QR code using your Authenticator app');
    } catch (error) {
        logger.error('updateUserMfa error:', error);
        return sendError(res, error.message || 'Internal Server Error', 'Failed to update mfa info', 500);
    }
}

/**
 * @swagger
 * /users/update/mfa/verify-mfa:
 *   put:
 *     summary: Verify MFA token and store secret
 *     description: Verifies the TOTP token entered by the user against the temporary MFA secret stored in Redis. If valid, saves the MFA secret in the user's record.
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
 *             required:
 *               - token
 *             properties:
 *               token:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: MFA updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: Invalid token or session expired
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Unauthorized – Invalid user
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function verifyAndSaveMfa(req, res) {
    try {
        const { userId } = req.user;
        const { token } = req.body;

        if (!token) {
            return sendError(res, 'Missing Token', 'MFA token is required', 400);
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
                purpose: 'MFA_UPDATE',
                secret: { not: null },
                expiresAt: { gt: new Date() },
            },
        });

        if (!otpRecord || !otpRecord.secret) {
            return sendError(res, 'No MFA setup found', 'Setup expired or not initiated', 400);
        }

        const isVerified = speakeasy.totp.verify({
            secret: otpRecord.secret,
            encoding: 'base32',
            token,
            window: 1,
        });

        if (!isVerified) {
            return sendError(res, 'Invalid code', 'MFA token verification failed', 400);
        }

        await prisma.user.update({
            where: { id: userId },
            data: { mfaSecret: otpRecord.secret },
        });

        await prisma.userOtp.delete({ where: { id: otpRecord.id } });

        return sendSuccess(res, null, 'MFA updated successfully.');
    } catch (error) {
        logger.error('verifyAndSaveMfa error:', error);
        return sendError(res, 'Server error', 'Failed to verify MFA', 500);
    }
}

/**
 * @swagger
 * /users/update/email/verify-mfa:
 *   put:
 *     summary: Verify MFA token before allowing email change
 *     description: Verifies the user's MFA token to authorize a secure email change flow. If successful, a short-lived Redis flag is set allowing the user to proceed with changing their email.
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
 *             required:
 *               - token
 *             properties:
 *               token:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: MFA verified successfully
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
 *                   example: MFA verified. You may now provide a new email.
 *       400:
 *         description: Missing token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Invalid MFA token or unauthorized user
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: MFA not configured
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function verifyCurrentMfaForEmailChange(req, res) {
    try {
        const { userId } = req.user;
        const { token } = req.body;

        if (!token) {
            return sendError(res, 'Missing token', 'MFA token required', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, mfaSecret: true, phoneNumber: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }
        if (!user.mfaSecret) {
            return sendError(res, 'MFA not configured', 'Forbidden', 403);
        }

        const ok = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: 'base32',
            token,
            window: 1,
        });

        if (!ok) {
            return sendError(res, 'Invalid MFA token', 'Unauthorized', 401);
        }

        // Clean previous EMAIL_UPDATE records
        await prisma.userOtp.deleteMany({
            where: {
                email: user.email,
                purpose: 'EMAIL_UPDATE',
            },
        });

        await prisma.userOtp.create({
            data: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'EMAIL_UPDATE',
                code: '', // OTP not generated yet
                secret: '',
                expiresAt: new Date(Date.now() + 5 * 60 * 1000),
            },
        });

        return sendSuccess(res, null, 'MFA verified. You may now provide a new email.');
    } catch (err) {
        logger.error('verifyCurrentMfaForEmailChange error:', err);
        return sendError(res, err.message || "Internal Server Error", 'Failed to verify MFA', 500);
    }
}

/**
 * @swagger
 * /users/update/email/send-otp:
 *   put:
 *     summary: Send OTP to new email address
 *     description: After successful MFA verification, this endpoint sends an OTP to the new email address for confirmation.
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
 *             required:
 *               - newEmail
 *             properties:
 *               newEmail:
 *                 type: string
 *                 format: email
 *                 example: new.email@example.com
 *     responses:
 *       200:
 *         description: OTP sent to new email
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
 *                   example: OTP sent to new email.
 *       400:
 *         description: Missing or invalid new email
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: MFA step required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: Email already in use
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Server error while sending OTP
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function initiateNewEmailOtp(req, res) {
    try {
        const { userId } = req.user;
        const { newEmail, session } = req.body;

        if (!newEmail?.trim()) {
            return sendError(res, 'Missing fields', 'New email is required', 400);
        }
        if (!validateEmail(newEmail)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'EMAIL_UPDATE',
                expiresAt: { gt: new Date() },
            },
        });

        if (!otpRecord) {
            return sendError(res, 'MFA step required', 'Please verify MFA before changing email', 403);
        }

        const exists = await prisma.user.findUnique({
            where: { email: newEmail },
            select: { id: true },
        });
        if (exists) {
            return sendError(res, 'Email already in use', 'Choose a different email', 409);
        }

        const seonResult = await EditChecks({
            ...(session && { session }),
            userId: user.id,
            email: newEmail,
            emailDomain: newEmail.split('@')[1],
            phoneNumber: user.phoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.profile?.dob ? user.profile.dob.toISOString().split('T')[0] : '',
        }, req);

        if (!seonResult.success) {
            return sendError(res, "SEON check failed", "Failed to validate user for security checks", 500);
        }

        const fraudScore = seonResult.data.fraud_score;
        let seonStatus, seonMessage;

        if (seonResult.data.state === 'APPROVE') {
            seonStatus = "APPROVED";
            seonMessage = "Email change approved.";
        } else if (seonResult.data.state === 'REVIEW') {
            seonStatus = "IN_REVIEW";
            seonMessage = "Your email change request is under review based on SEON risk evaluation.";
        } else {
            seonStatus = "REJECTED";
            seonMessage = "Your email change request has been blocked based on SEON risk evaluation.";
        }

        if (seonStatus === "REJECTED") {
            return sendError(res, "EMAIL_UPDATE_BLOCKED", seonMessage, 403);
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        // Update the existing placeholder record with new email & OTP
        await prisma.userOtp.update({
            where: { id: otpRecord.id },
            data: {
                code: otp,
                secret: newEmail,
                expiresAt,
            },
        });

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(newEmail, otp, expiresAt, 'EMAIL_UPDATE', timezone);
        if (!resultEmail.success) {
            return sendError(res, 'Failed to send OTP', 'Failed to send OTP', 500);
        }

        return sendSuccess(res, null, 'OTP sent to new email.');
    } catch (err) {
        logger.error('initiateNewEmailOtp error:', err);
        return sendError(res, err.message || "Internal Server Error", 'Failed to send email OTP', 500);
    }
}

/**
 * @swagger
 * /users/update/email/resend-otp:
 *   post:
 *     summary: Resend OTP for email update
 *     description: Resends an OTP to the pending new email address during the email update process. Requires that the user has already initiated an email update request.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       description: No request body required. OTP is resent to the pending new email tied to the current user.
 *     responses:
 *       200:
 *         description: OTP resent successfully to the new email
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
 *                   example: "OTP has been resent to your new email address."
 *       400:
 *         description: No email update in progress or invalid state (no pending new email)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "No email update in progress"
 *       401:
 *         description: Unauthorized (user not found or invalid token)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "User not found"
 *       500:
 *         description: Server error while resending email update OTP
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Failed to resend Email OTP"
 */
export async function resendotpForResetEmail(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            return sendError(res, "User not found", "Unauthorized", 401);
        }

        // Find existing EMAIL_UPDATE OTP record (must exist from initiateNewEmailOtp)
        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: "EMAIL_UPDATE",
                expiresAt: { gt: new Date() }, // still valid
            },
            orderBy: { createdAt: "desc" },
        });

        if (!otpRecord) {
            return sendError(
                res,
                "No email update in progress",
                "Please initiate email update first",
                400
            );
        }

        const newEmail = otpRecord.secret;
        if (!newEmail) {
            return sendError(
                res,
                "Invalid state",
                "New email not found for update request",
                400
            );
        }

        // 🔥 Use helper to resend OTP to the pending new email
        const result = await resendOtpHelper(
            {
                email: newEmail,
                phoneNumber: user.phoneNumber,
                purpose: "EMAIL_UPDATE",
            },
            req,
            res
        );

        if (!result?.success) return; // helper already handled error response
        return sendSuccess(res, null, result.message);
    } catch (err) {
        logger.error("resendOtpForResetEmail error:", err);
        return sendError(res, err.message, "Failed to resend Email OTP", 500);
    }
}

/**
 * @swagger
 * /users/update/email/verify-otp:
 *   put:
 *     summary: Confirm new email with OTP
 *     description: Confirms the pending email change by verifying the OTP. Updates the user's email if OTP is correct and not expired.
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
 *             required:
 *               - newEmail
 *               - otp
 *             properties:
 *               newEmail:
 *                 type: string
 *                 format: email
 *                 example: new.email@example.com
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Email updated successfully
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
 *                   example: Email updated successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     oldEmail:
 *                       type: string
 *                       format: email
 *                       example: old.email@example.com
 *                     newEmail:
 *                       type: string
 *                       format: email
 *                       example: new.email@example.com
 *       400:
 *         description: Invalid or expired OTP, or email mismatch
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: User not found or unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: Email already in use
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error or email notification failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function confirmNewEmail(req, res) {
    try {
        const { userId } = req.user;
        const { newEmail, otp } = req.body;

        if (!newEmail?.trim() || !otp?.trim()) {
            return sendError(res, 'Missing fields', 'New email and OTP are required', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, phoneNumber: true },
        });
        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'EMAIL_UPDATE',
                expiresAt: { gt: new Date() },
            },
        });

        if (!otpRecord || otpRecord.code !== otp) {
            return sendError(res, 'Invalid OTP', 'OTP is incorrect or expired', 400);
        }

        if (otpRecord.secret?.toLowerCase() !== newEmail.toLowerCase()) {
            return sendError(res, 'Email mismatch', 'New email does not match pending request', 400);
        }

        const exists = await prisma.user.findUnique({
            where: { email: newEmail },
            select: { id: true },
        });
        if (exists) {
            return sendError(res, 'Email already in use', 'Choose a different email', 409);
        }

        const template = await createEmailChangeNotificationTemplate(user.email, newEmail);

        const resultOld = await sendEmail({
            to: user.email,
            subject: template.subject,
            textBody: template.textBody,
            htmlBody: template.htmlBody,
        });

        const resultNew = await sendEmail({
            to: newEmail,
            subject: template.subject,
            textBody: template.textBody,
            htmlBody: template.htmlBody,
        });

        if (!resultOld.success || !resultNew.success) {
            return sendError(res, 'Failed to send email', 'Email change failed', 500);
        }

        await prisma.user.update({
            where: { id: userId },
            data: { email: newEmail },
        });

        await prisma.userOtp.delete({
            where: { id: otpRecord.id },
        });

        return sendSuccess(res, { oldEmail: user.email, newEmail }, 'Email updated successfully.');
    } catch (err) {
        logger.error('confirmNewEmail error:', err);
        return sendError(res, err.message || "Internal Server Error", 'Failed to update email', 500);
    }
}

/**
 * @swagger
 * /users/update/phone-number/verify-mfa:
 *   put:
 *     summary: Verify current MFA before changing phone number
 *     description: Verifies the user's Multi-Factor Authentication (MFA) token before allowing a phone number change. Creates a short-lived PHONE_UPDATE authorization record if successful.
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
 *             required:
 *               - token
 *             properties:
 *               token:
 *                 type: string
 *                 description: MFA token from authenticator app
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: MFA verified successfully. User may proceed with phone number change.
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
 *                   example: "MFA verified. You may now provide a new phone number."
 *       400:
 *         description: Missing or invalid MFA token
 *       401:
 *         description: Unauthorized or user not found
 *       403:
 *         description: MFA not configured
 *       500:
 *         description: Internal server error
 */
export async function verifyCurrentMfaForPhoneNumberChange(req, res) {
    try {
        const { userId } = req.user;
        const { token } = req.body;

        if (!token) {
            return sendError(res, 'Missing token', 'MFA token required', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, phoneNumber: true, mfaSecret: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }
        if (!user.mfaSecret) {
            return sendError(res, 'MFA not configured', 'Forbidden', 403);
        }

        const ok = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: 'base32',
            token,
            window: 1,
        });

        if (!ok) {
            return sendError(res, 'Invalid MFA token', 'Unauthorized', 401);
        }

        // Clean previous EMAIL_UPDATE records
        await prisma.userOtp.deleteMany({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'PHONE_UPDATE',
            },
        });

        await prisma.userOtp.create({
            data: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                purpose: 'PHONE_UPDATE',
                code: '', // OTP not generated yet
                secret: '',
                expiresAt: new Date(Date.now() + 5 * 60 * 1000),
            },
        });

        return sendSuccess(res, null, 'MFA verified. You may now provide a new phone number.');
    } catch (err) {
        logger.error('verifyCurrentMfaForEmailChange error:', err);
        return sendError(res, err.message || "Internal Server Error", 'Failed to verify MFA', 500);
    }
}

/**
 * @swagger
 * /users/update/phone-number/send-otp:
 *   put:
 *     summary: Initiate OTP for new phone number
 *     description: Sends a One-Time Password (OTP) to the provided new phone number, after verifying that the MFA step for phone number change has been completed.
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
 *             required:
 *               - newPhoneNumber
 *             properties:
 *               newPhoneNumber:
 *                 type: string
 *                 description: New phone number in international format
 *                 example: "+14155552671"
 *     responses:
 *       200:
 *         description: OTP sent successfully to the new phone number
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
 *                   example: "OTP sent to new phone number."
 *       400:
 *         description: Missing required fields or invalid phone number format
 *       401:
 *         description: User not found
 *       403:
 *         description: MFA verification step not completed
 *       409:
 *         description: New phone number is already in use
 *       500:
 *         description: Internal server error
 */
export async function initiateNewPhoneNumberOtp(req, res) {
    try {
        const { userId } = req.user;
        const { newPhoneNumber, session } = req.body;

        if (!newPhoneNumber) {
            return sendError(res, 'Missing fields', 'New Phone Number is required', 400);
        }

        const phoneResult = phone(newPhoneNumber);
        if (!phoneResult.isValid) {
            return sendError(res, 'Invalid phone number format', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, phoneNumber: true },
        });

        if (!user) return sendError(res, 'User not found', 'Unauthorized', 401);

        const authFlag = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber ?? '',
                purpose: 'PHONE_UPDATE',
                expiresAt: { gt: new Date() },
            },
        });

        if (!authFlag || new Date(authFlag.expiresAt) < new Date()) {
            return sendError(res, 'MFA step required', 'Please verify MFA before changing phone number', 403);
        }

        const exists = await prisma.user.findFirst({
            where: { phoneNumber: newPhoneNumber },
        });
        if (exists) {
            return sendError(res, 'Phone number already in use', 'Choose a different phone number', 409);
        }

        const seonResult = await EditChecks({
            ...(session && { session }),
            userId: user.id,
            email: user.email,
            emailDomain: user.email.split('@')[1],
            phoneNumber: newPhoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.profile?.dob ? user.profile.dob.toISOString().split('T')[0] : '',
        }, req);

        if (!seonResult.success) {
            return sendError(res, "SEON check failed", "Failed to validate user for security checks", 500);
        }

        const fraudScore = seonResult.data.fraud_score;
        let seonStatus, seonMessage;

        if (seonResult.data.state === 'APPROVE') {
            seonStatus = "APPROVED";
            seonMessage = "Phone Number change approved.";
        } else if (seonResult.data.state === 'REVIEW') {
            seonStatus = "IN_REVIEW";
            seonMessage = "Your Phone Number change request is under review based on SEON risk evaluation.";
        } else {
            seonStatus = "REJECTED";
            seonMessage = "Your Phone Number change request has been blocked based on SEON risk evaluation.";
        }

        if (seonStatus === "REJECTED") {
            return sendError(res, "PHONE_NUMBER_UPDATE_BLOCKED", seonMessage, 403);
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        await prisma.userOtp.update({
            where: { id: authFlag.id },
            data: {
                code: otp,
                secret: newPhoneNumber, // Store new number temporarily
                expiresAt,
            },
        });

        const resultSms = await sendOTPBySms(newPhoneNumber, otp, expiresAt, 'PHONE_UPDATE');

        if (!resultSms.success) {
            return sendError(res, 'Failed to send OTP', 'Failed to send OTP', 500);
        }

        return sendSuccess(res, null, 'OTP sent to new phone number.');
    } catch (err) {
        logger.error('initiateNewEmailOtp error:', err);
        return sendError(res, err.message || "Internal Server Error", 'Failed to send email OTP', 500);
    }
}

/**
 * @swagger
 * /users/update/phone-number/resend-otp:
 *   post:
 *     summary: Resend OTP for phone number update
 *     description: Resends an OTP to the new pending phone number during the phone update process. Requires that the user has already initiated a phone update request.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       description: No request body required. OTP is resent to the new phone number tied to the current user.
 *     responses:
 *       200:
 *         description: OTP resent successfully to the new phone number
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
 *                   example: "OTP resent to new phone number."
 *       400:
 *         description: No pending phone update found for the user
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "No pending phone update"
 *       401:
 *         description: Unauthorized (user not found or invalid token)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "User not found"
 *       404:
 *         description: OTP session not found (must re-initiate phone update)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "OTP session not found"
 *       500:
 *         description: Server error while resending phone update OTP
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 error:
 *                   type: string
 *                   example: "Failed to resend Email OTP"
 */
export async function resendotpForResetPhoneNumber(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { email: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const authFlag = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                purpose: 'PHONE_UPDATE',
                expiresAt: { gt: new Date() },
            },
        });

        if (!authFlag) {
            return sendError(
                res,
                'OTP session not found',
                'Please initiate phone update again',
                404
            );
        }

        // Get the temporary phone number stored in `secret`
        const newPhoneNumber = authFlag.secret;
        if (!newPhoneNumber) {
            return sendError(
                res,
                'No pending phone update',
                'Please initiate phone update again',
                400
            );
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        await prisma.userOtp.update({
            where: { id: authFlag.id },
            data: {
                code: otp,
                expiresAt,
            },
        });

        const resultSms = await sendOTPBySms(
            newPhoneNumber,
            otp,
            expiresAt,
            'PHONE_UPDATE'
        );

        if (!resultSms.success) {
            return sendError(res, 'Failed to send OTP', 'Failed to send OTP', 500);
        }

        return sendSuccess(res, null, 'OTP resent to new phone number.');
    } catch (err) {
        return sendError(res, err.message, "Failed to resend Email OTP", 500);
    }
}

/**
 * @swagger
 * /users/update/phone-number/verify-otp:
 *   put:
 *     summary: Confirm new phone number with OTP
 *     description: Verifies the OTP sent to the new phone number and updates the user's phone number if valid.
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
 *             required:
 *               - newPhoneNumber
 *               - otp
 *             properties:
 *               newPhoneNumber:
 *                 type: string
 *                 description: New phone number in international format
 *                 example: "+14155552671"
 *               otp:
 *                 type: string
 *                 description: The OTP code received via SMS
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Phone number updated successfully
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
 *                   example: "Phone number updated successfully."
 *                 data:
 *                   type: object
 *                   properties:
 *                     oldPhoneNumber:
 *                       type: string
 *                       nullable: true
 *                       example: "+14155550000"
 *                     newPhoneNumber:
 *                       type: string
 *                       example: "+14155552671"
 *       400:
 *         description: Missing fields, invalid OTP, or expired session
 *       401:
 *         description: User not found
 *       409:
 *         description: Phone number already in use
 *       500:
 *         description: Internal server error
 */
export async function confirmNewPhoneNumber(req, res) {
    try {
        const { userId } = req.user;
        const { newPhoneNumber, otp } = req.body;

        if (!newPhoneNumber || !otp) {
            return sendError(res, 'Missing fields', 'Phone number and OTP are required', 400);
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { phoneNumber: true, email: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email: user.email,
                phoneNumber: user.phoneNumber ?? '',
                purpose: 'PHONE_UPDATE',
                expiresAt: { gt: new Date() },
            },
        });

        if (
            !otpRecord ||
            otpRecord.code !== otp ||
            otpRecord.secret !== newPhoneNumber ||
            new Date(otpRecord.expiresAt) < new Date()
        ) {
            return sendError(res, 'Invalid or expired OTP', 'Incorrect code or expired session', 400);
        }

        const exists = await prisma.user.findFirst({
            where: { phoneNumber: newPhoneNumber },
        });

        if (exists) {
            return sendError(res, 'Phone number already in use', 'Choose a different phone number', 409);
        }

        const oldPhoneNumber = user.phoneNumber;

        //  Fetch notification settings for user
        // const notificationSetting = await prisma.notificationSetting.findUnique({
        //     where: { userId },
        //     select: { phone: true },
        // });

        // if (!notificationSetting) {
        // return sendError(res, "Not Found", "User notification not found", 404);
        // }

        // if (notificationSetting?.phone === "on") {
        const [resultOld, resultNew] = await Promise.all([
            oldPhoneNumber
                ? sendMessage({
                    to: oldPhoneNumber,
                    messageBody: `Your number has been updated from ${oldPhoneNumber} to ${newPhoneNumber} for Prospera.`,
                })
                : { success: true },
            sendMessage({
                to: newPhoneNumber,
                messageBody: `Your number has been updated from ${oldPhoneNumber} to ${newPhoneNumber} for Prospera.`,
            }),
        ]);

        if (!resultOld.success && !resultNew.success) {
            return sendError(res, 'Failed to send SMS notifications', 'Phone number update failed', 500);
        }
        // }

        await prisma.user.update({
            where: { id: userId },
            data: {
                phoneNumber: newPhoneNumber,
            },
        });

        await prisma.userOtp.delete({
            where: { id: otpRecord.id },
        });

        return sendSuccess(res, { oldPhoneNumber, newPhoneNumber }, 'Phone number updated successfully.');
    } catch (err) {
        logger.error('confirmNewEmail error:', err);
        return sendError(res, err.message || "Internal Server Error", 'Failed to update email', 500);
    }
}

/**
 * @swagger
 * /users/assets/details:
 *   get:
 *     summary: Get user dashboard details
 *     description: Fetches the authenticated user's dashboard data including preferred currency, crypto wallets, fiat vault holdings, token holdings, total wallet balance, profit/loss, and asset allocations.
 *     tags:
 *       - users
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard details fetched successfully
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
 *                   example: Success
 *                 data:
 *                   type: object
 *                   properties:
 *                     preferredCurrency:
 *                       type: string
 *                       example: USD
 *                     wallets:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           token:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                               code:
 *                                 type: string
 *                               name:
 *                                 type: string
 *                               symbol:
 *                                 type: string
 *                               logoUrl:
 *                                 type: string
 *                                 nullable: true
 *                               isActive:
 *                                 type: boolean
 *                           amount:
 *                             type: string
 *                             example: "1030"
 *                           price:
 *                             type: string
 *                             example: "1.0000"
 *                           valueInPreferredCurrency:
 *                             type: string
 *                             example: "1030.0000"
 *                           change24hPercentage:
 *                             type: string
 *                             example: "1.75"
 *                           networks:
 *                             type: array
 *                             items:
 *                               type: object
 *                               properties:
 *                                 id:
 *                                   type: string
 *                                 name:
 *                                   type: string
 *                                 code:
 *                                   type: string
 *                                 address:
 *                                   type: string
 *                                 amount:
 *                                   type: string
 *                     fiatVault:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           currency:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                               code:
 *                                 type: string
 *                                 example: USD
 *                               name:
 *                                 type: string
 *                                 example: US Dollar
 *                               symbol:
 *                                 type: string
 *                                 example: $
 *                           amount:
 *                             type: string
 *                             example: "43035"
 *                           valueInPreferredCurrency:
 *                             type: string
 *                             example: "43035.0000"
 *                     tokenHoldings:
 *                       type: object
 *                       properties:
 *                         liquid:
 *                           type: number
 *                           example: 96154.053171
 *                         staked:
 *                           type: number
 *                           example: 0
 *                         total:
 *                           type: string
 *                           example: "96154.0532"
 *                         token:
 *                           type: string
 *                           example: PUSD
 *                         pricePerToken:
 *                           type: string
 *                           example: "1.0000"
 *                     totalWalletBalance:
 *                       type: string
 *                       example: "44480.4105"
 *                     totaltokenEarned:
 *                       type: string
 *                       example: "0"
 *                     profitLoss:
 *                       type: object
 *                       properties:
 *                         value:
 *                           type: number
 *                           example: 0
 *                         change24hPercentage:
 *                           type: string
 *                           example: "1.75"
 *                     allocations:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           type:
 *                             type: string
 *                             enum: [fiat, crypto, tokenHolding]
 *                             example: crypto
 *                           code:
 *                             type: string
 *                             example: PUSD
 *                           name:
 *                             type: string
 *                             example: Prospera Tokens
 *                           amount:
 *                             type: string
 *                             example: "96154.0532"
 *                           valueInPreferredCurrency:
 *                             type: string
 *                             example: "96154.0532"
 *                           percentage:
 *                             type: string
 *                             example: "68.37"
 *       401:
 *         description: Unauthorized - missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Unauthorized
 *                 error:
 *                   type: string
 *                   example: Unauthorized
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: User not found
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Internal Server Error
 *                 error:
 *                   type: string
 *                   example: Detailed error message
 */
export async function getUserDashboardDetail(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                preferredCurrency: true,
                tokenHoldings: true,
                fiatVault: {
                    include: {
                        holdings: {
                            include: {
                                currency: true,
                            },
                        },
                    },
                },
                vault: {
                    include: {
                        wallets: {
                            include: {
                                tokenNetwork: {
                                    include: {
                                        token: true,
                                        network: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        if (!user) return sendError(res, null, "User not found", 404);

        const preferredCurrencyCode = user.preferredCurrency?.code || env.DEFAULT_CURRENCY;

        // ================================
        // Group Crypto Wallets by Token
        // ================================
        const wallets = (user.vault?.wallets || []).reduce((acc, wallet) => {
            const tokenCode = wallet.tokenNetwork.token.code;

            if (!acc[tokenCode]) {
                acc[tokenCode] = {
                    token: wallet.tokenNetwork.token,
                    totalAmount: new Decimal(0),
                    networks: [],
                };
            }

            acc[tokenCode].totalAmount = acc[tokenCode].totalAmount.plus(new Decimal(wallet.amount));
            acc[tokenCode].networks.push({
                id: wallet.tokenNetwork.network.id,
                name: wallet.tokenNetwork.network.name,
                code: wallet.tokenNetwork.network.code,
                address: wallet.address,
                amount: wallet.amount,
            });

            return acc;
        }, {});

        // ================================
        // Get Crypto Prices + Calculate Value
        // ================================
        const mergedWallets = await Promise.all(
            Object.values(wallets).map(async (entry) => {
                const amount = entry.totalAmount.toNumber();
                let price = 0;
                let valueInPreferredCurrency = 0;

                try {
                    // Fetch price for this token in preferred currency
                    price = await getCryptoExchangeRate(entry.token.id, user?.preferredCurrency?.id);
                    valueInPreferredCurrency = amount * price;
                } catch (err) {
                    console.error(`Error fetching price for ${entry.token.code}:`, err.message);
                }

                return {
                    token: entry.token,
                    amount: amount.toString(),
                    price: price.toFixed(4),
                    valueInPreferredCurrency: valueInPreferredCurrency.toFixed(4),
                    change24hPercentage: "1.75",        // hardcoded for now
                    networks: entry.networks.sort((a, b) => {
                        const diff = Number(b.amount) - Number(a.amount);
                        if (diff !== 0) return diff;
                        return a.name.localeCompare(b.name);
                    }),
                };
            })
        );

        // Sort by value first, then token name
        const sortedWallets = mergedWallets.sort((a, b) => {
            if (Number(b.amount) !== Number(a.amount)) {
                return Number(b.amount) - Number(a.amount);
            }
            return a.token.name.localeCompare(b.token.name);
        });


        // ================================
        // Fiat Vault Holdings with Conversion
        // ================================
        let totalFiatValue = 0;
        const fiatHoldingsWithValue = [];

        for (const holding of user.fiatVault?.holdings || []) {
            const amount = Number(holding.amount) || 0;
            const currencyCode = holding.currency.code;
            let valueInPreferredCurrency = amount;

            if (currencyCode !== preferredCurrencyCode) {
                try {
                    const rate = await getExchangeRate(holding.currency.id, user?.preferredCurrency?.id);
                    if (rate && !isNaN(rate)) {
                        valueInPreferredCurrency = amount * rate;
                    }
                } catch (err) {
                    console.error(
                        `Error converting ${currencyCode} to ${preferredCurrencyCode}:`,
                        err.message
                    );
                }
            }

            totalFiatValue += valueInPreferredCurrency;

            fiatHoldingsWithValue.push({
                ...holding,
                valueInPreferredCurrency: valueInPreferredCurrency.toFixed(4),
            });
        }

        // ================================
        // Token Holdings (Staked + Liquid)
        // ================================
        const liquidTokens = Number(user.tokenHoldings?.liquidTokens || 0);
        const stakedTokens = Number(user.tokenHoldings?.stakedTokens || 0);
        const totalTokens = liquidTokens + stakedTokens;

        // ================================
        // Get PROSPERA Token Price
        // ================================
        const prosperaPriceEntry = await getProsperaTokenprice();

        const prosperaPrice = Number(prosperaPriceEntry?.price || 0);
        const tokenHoldingsValue = totalTokens * prosperaPrice;

        const tokenHoldings = {
            liquid: liquidTokens,
            staked: stakedTokens,
            total: tokenHoldingsValue.toFixed(4),
            token: prosperaPriceEntry.token.code,
            pricePerToken: prosperaPrice.toFixed(4),
        };

        // ================================
        // Calculate Total Wallet Balance
        // ================================
        const cryptoTotalValue = sortedWallets.reduce(
            (sum, w) => sum + Number(w.valueInPreferredCurrency),
            0
        );

        const totalWalletBalance = Number(totalFiatValue) + Number(cryptoTotalValue);

        // ================================
        // Asset Allocation Calculation
        // ================================
        let allocations = [];

        const grandTotal =
            Number(totalFiatValue) +
            Number(cryptoTotalValue);

        if (grandTotal > 0) {
            // Fiat Holdings
            for (const fiat of fiatHoldingsWithValue) {
                const valueInPreferredCurrency = Number(fiat.valueInPreferredCurrency);
                allocations.push({
                    type: "fiat",
                    code: fiat.currency.code,
                    name: fiat.currency.name,
                    amount: fiat.amount,
                    valueInPreferredCurrency,
                    percentage: (valueInPreferredCurrency / grandTotal) * 100,
                });
            }

            // Wallet Tokens
            for (const wallet of sortedWallets) {
                const valueInPreferredCurrency = Number(wallet.valueInPreferredCurrency);
                allocations.push({
                    type: "crypto",
                    code: wallet.token.code,
                    name: wallet.token.name,
                    amount: wallet.amount,
                    valueInPreferredCurrency,
                    percentage: (valueInPreferredCurrency / grandTotal) * 100,
                });
            }

            // Sort by percentage (descending)
            allocations = allocations.sort((a, b) => b.percentage - a.percentage);

            // Format percentage to 2 decimals
            allocations = allocations.map(a => ({
                ...a,
                percentage: a.percentage.toFixed(2),
                valueInPreferredCurrency: a.valueInPreferredCurrency.toFixed(4),
            }));
        }

        const profitLoss = {
            value: 0,
            change24hPercentage: "1.75",        // hardcoded for now
        }

        // ================================
        // Final Response
        // ================================
        return sendSuccess(res, {
            preferredCurrency: preferredCurrencyCode,
            wallets: sortedWallets,
            tokenHoldings,
            totalWalletBalance: totalWalletBalance.toFixed(4),
            totaltokenEarned: "0",
            profitLoss,
            allocations,
            fiatHoldings: fiatHoldingsWithValue,
        });
    } catch (error) {
        logger.error('getUserDashboardDetail error:', error);
        return sendError(res, error.message || "Internal Server Error", 'Failed to update email', 500);
    }
}

/**
 * @swagger
 * /users/update/onboarding-questionnaire:
 *   put:
 *     summary: Update onboarding questionnaire for the authenticated user
 *     description: >
 *       Updates the onboarding questionnaire fields for the authenticated user.
 *       Only provided fields are updated; missing ones retain their previous values.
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
 *               employmentStatus:
 *                 type: string
 *                 enum:
 *                   - BUSINESS_OWNER
 *                   - SENIOR_EXECUTIVE
 *                   - PROFESSIONAL
 *                   - INVESTOR
 *                   - RETIRED
 *                   - TRUST_BENEFICIARY
 *                   - FAMILY_OFFICE_REPRESENTATIVE
 *                   - OTHER
 *                 example: BUSINESS_OWNER
 *               annualIncome:
 *                 type: string
 *                 enum:
 *                   - BETWEEN_250K_500K
 *                   - BETWEEN_500K_1M
 *                   - BETWEEN_1M_5M
 *                   - ABOVE_5M
 *                 example: BETWEEN_500K_1M
 *               netWorth:
 *                 type: string
 *                 enum:
 *                   - BETWEEN_1M_5M
 *                   - BETWEEN_5M_10M
 *                   - BETWEEN_10M_25M
 *                   - ABOVE_25M
 *                 example: BETWEEN_5M_10M
 *               expectedInvestedVolume:
 *                 type: string
 *                 enum:
 *                   - BETWEEN_100K_250K
 *                   - BETWEEN_250K_500K
 *                   - BETWEEN_500K_1M
 *                   - ABOVE_1M
 *                 example: BETWEEN_250K_500K
 *               sourceOfFunds:
 *                 type: string
 *                 enum:
 *                   - BUSINESS_INCOME
 *                   - SALE_OF_ASSETS
 *                   - INVESTMENT_RETURNS
 *                   - REAL_ESTATE_SALE
 *                   - INHERITANCE
 *                   - PRIVATE_EQUITY_EXIT
 *                   - CRYPTO_LIQUIDITY_EVENT
 *                   - OTHER
 *                 example: BUSINESS_INCOME
 *               riskTolerance:
 *                 type: string
 *                 enum:
 *                   - LOW
 *                   - MODERATE
 *                   - HIGH
 *                 example: MODERATE
 *               proofOfFundBankStatementUrl:
 *                 type: string
 *                 format: uri
 *                 example: https://s3.amazonaws.com/uploads/proof-bank.pdf
 *               proofOfFundInvestmentStatementUrl:
 *                 type: string
 *                 format: uri
 *                 example: https://s3.amazonaws.com/uploads/proof-investment.pdf
 *     responses:
 *       200:
 *         description: Onboarding questionnaire updated successfully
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
 *                   example: Onboarding questionnaire updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: d5e8f6a7-1234-4bcd-8f9a-0abc1234def5
 *                     employmentStatus:
 *                       type: string
 *                       example: BUSINESS_OWNER
 *                     annualIncome:
 *                       type: string
 *                       example: BETWEEN_500K_1M
 *                     netWorth:
 *                       type: string
 *                       example: BETWEEN_5M_10M
 *                     expectedInvestedVolume:
 *                       type: string
 *                       example: BETWEEN_250K_500K
 *                     sourceOfFunds:
 *                       type: string
 *                       example: BUSINESS_INCOME
 *                     riskTolerance:
 *                       type: string
 *                       example: MODERATE
 *                     proofOfFundBankStatementUrl:
 *                       type: string
 *                       example: https://s3.amazonaws.com/uploads/proof-bank.pdf
 *                     proofOfFundInvestmentStatementUrl:
 *                       type: string
 *                       example: https://s3.amazonaws.com/uploads/proof-investment.pdf
 *       400:
 *         description: Bad Request — Invalid input or missing questionnaire
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Invalid annual income
 *       404:
 *         description: User or questionnaire not found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: User not found
 *       500:
 *         description: Internal Server Error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Failed to update Onboarding Questionnaire
 */
export async function updateOnboardingQuestionnaire(req, res) {
    try {
        const { userId } = req.user;
        const {
            employmentStatus,
            annualIncome,
            netWorth,
            expectedInvestedVolume,
            sourceOfFunds,
            riskTolerance,
            proofOfFundBankStatementUrl,
            proofOfFundInvestmentStatementUrl,
        } = req.body;

        if (!userId) {
            return sendError(res, 'User ID is required', 'Bad Request', 400);
        }

        const allowedEmploymentStatuses = [
            'BUSINESS_OWNER',
            'SENIOR_EXECUTIVE',
            'PROFESSIONAL',
            'INVESTOR',
            'RETIRED',
            'TRUST_BENEFICIARY',
            'FAMILY_OFFICE_REPRESENTATIVE',
            'OTHER',
        ];

        const allowedAnnualIncomes = [
            'BETWEEN_250K_500K',
            'BETWEEN_500K_1M',
            'BETWEEN_1M_5M',
            'ABOVE_5M',
        ];

        const allowedNetWorths = [
            'BETWEEN_1M_5M',
            'BETWEEN_5M_10M',
            'BETWEEN_10M_25M',
            'ABOVE_25M',
        ];

        const allowedInvestedVolumes = [
            'BETWEEN_100K_250K',
            'BETWEEN_250K_500K',
            'BETWEEN_500K_1M',
            'ABOVE_1M',
        ];

        const allowedSourcesOfFunds = [
            'BUSINESS_INCOME',
            'SALE_OF_ASSETS',
            'INVESTMENT_RETURNS',
            'REAL_ESTATE_SALE',
            'INHERITANCE',
            'PRIVATE_EQUITY_EXIT',
            'CRYPTO_LIQUIDITY_EVENT',
            'OTHER',
        ];

        const allowedRiskTolerances = ['LOW', 'MODERATE', 'HIGH'];

        // Validate enums only if provided
        if (employmentStatus && !allowedEmploymentStatuses.includes(employmentStatus)) {
            return sendError(res, 'Invalid employment status', 'Bad Request', 400);
        }
        if (annualIncome && !allowedAnnualIncomes.includes(annualIncome)) {
            return sendError(res, 'Invalid annual income', 'Bad Request', 400);
        }
        if (netWorth && !allowedNetWorths.includes(netWorth)) {
            return sendError(res, 'Invalid net worth', 'Bad Request', 400);
        }
        if (expectedInvestedVolume && !allowedInvestedVolumes.includes(expectedInvestedVolume)) {
            return sendError(res, 'Invalid expected invested volume', 'Bad Request', 400);
        }
        if (sourceOfFunds && !allowedSourcesOfFunds.includes(sourceOfFunds)) {
            return sendError(res, 'Invalid source of funds', 'Bad Request', 400);
        }
        if (riskTolerance && !allowedRiskTolerances.includes(riskTolerance)) {
            return sendError(res, 'Invalid risk tolerance', 'Bad Request', 400);
        }

        // Check if user and onboarding questionnaire exist
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { onboardingQuestionnaire: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Not Found', 404);
        }

        if (!user.onboardingQuestionnaire) {
            return sendError(
                res,
                'Onboarding questionnaire not found for user',
                'Bad Request',
                400
            );
        }

        // Preserve existing proofOfFund URLs if not provided
        const updatedData = {
            employmentStatus: employmentStatus ?? user.onboardingQuestionnaire.employmentStatus,
            annualIncome: annualIncome ?? user.onboardingQuestionnaire.annualIncome,
            netWorth: netWorth ?? user.onboardingQuestionnaire.netWorth,
            expectedInvestedVolume:
                expectedInvestedVolume ?? user.onboardingQuestionnaire.expectedInvestedVolume,
            sourceOfFunds: sourceOfFunds ?? user.onboardingQuestionnaire.sourceOfFunds,
            riskTolerance: riskTolerance ?? user.onboardingQuestionnaire.riskTolerance,
            proofOfFundBankStatementUrl:
                proofOfFundBankStatementUrl ??
                user.onboardingQuestionnaire.proofOfFundBankStatementUrl,
            proofOfFundInvestmentStatementUrl:
                proofOfFundInvestmentStatementUrl ??
                user.onboardingQuestionnaire.proofOfFundInvestmentStatementUrl,
        };

        const updatedQuestionnaire = await prisma.onboardingQuestionnaire.update({
            where: { id: user.onboardingQuestionnaire.id },
            data: updatedData,
        });

        return sendSuccess(res, updatedQuestionnaire, 'Onboarding questionnaire updated successfully', 200);
    } catch (error) {
        logger.error('updateOnboardingQuestionnaire error:', error);
        return sendError(res, error.message || "Internal Server Error", 'Failed to update Onboarding Questionnaire', 500);
    }
}

export async function listZohoTickets(req, res) {
    try {
        const response = await api.get("/tickets?include=contacts,assignee,departments,team,isRead");

        // Send formatted response
        return sendSuccess(res, "Tickets fetched successfully", response.data);
    } catch (error) {
        console.error("Error fetching Zoho tickets:", {
            status: error.response?.status,
            data: error.response?.data,
            message: error.message,
        });

        return sendError(
            res,
            error.response?.data?.message || "Failed to fetch tickets",
            error.response?.data,
            error.response?.status || 500
        );
    }
}


export async function checktranscation(req, res) {
    try {
        const transactionId = "cmg1ylw2r0002bm0nxi8kxn3q";

        const tx = await prisma.fiatTransaction.findUnique({
            where: { id: transactionId },
            include: { user: true, currency: true }
        });

        console.log(tx);


        const response = await checkTranscationOnSeon({
            action_type: "Deposits",
            email: tx.user.email || null,
            user_fullname: tx.user.name || null,
            phone_number: tx.user.phoneNumber || null,
            ip: "0.0.0.0" || null,
            transaction_id: tx.id || null,
            user_bank_account: tx.metadata.accountNumber || null,
            user_bank_name: tx.metadata.bankName || null,
            payment_mode: tx.paymentMethod || null,
            transaction_type: tx.type || null,
            transaction_amount: "10000" || null,
            transaction_currency: tx.currency.code || null,
            billing_country: "US" || null,
        });

        console.log(response);

        return sendSuccess(res, { tx, response }, "transaction checked successfully");
    } catch (error) {
        console.error("Error fetching checktranscation:", {
            error
        });

        return sendError(
            res,
            error.response?.data?.message || "Failed to fetch tickets",
            "Failed to fetch tickets",
            error.response?.status || 500
        );
    }
}