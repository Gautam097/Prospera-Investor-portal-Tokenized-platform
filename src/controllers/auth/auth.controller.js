import prisma from '../../lib/prisma.js';
import bcrypt from 'bcrypt';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';
import {
    compareHashedToken,
    generateAccessToken,
    generateRefreshToken,
    hashToken,
    setCookie,
    verifyRefreshToken,
} from '../../utils/auth.utils.js';
import { getRedirectUrl } from '../../utils/redirect.utils.js';
import { validateEmail, validatePassword } from '../../validators/index.js';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { UAParser } from 'ua-parser-js';
import geoip from 'geoip-lite';
import { generateOTP, sendOTPByEmail, sendOTPBySms } from '../../utils/otp.js';
import { generateKybUrl, generateKycUrl, getApplicantInfo } from '../../services/sumsub/index.js';
import pkg from 'phone';
import { getDefaultPerferedCurrency } from '../../models/wallet.models.js';
import { createUserVault } from '../../services/fireblock/index.js';
import { generateProsperaId, getTimezone } from '../../utils/index.js';
import { handleRefreshToken } from '../../services/auth/auth.js';
import { zohoAccountCreation } from '../../services/zoho/contacts.js';
import { checkFraud, EditChecks, LoginChecks, RegistrationChecks } from '../../services/seon/checks.js';
import { getDefaultRoleForUser, validateUsername } from '../../models/user.models.js';
const phone = pkg.default;

/**
 * @swagger
 * /auth/register/init:
 *   post:
 *     tags:
 *       - auth
 *     summary: Initiate user registration
 *     description: >
 *       Validates user input, checks for existing accounts, hashes the password, stores a pending registration,
 *       and sends a registration OTP to the user's email.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - phoneNumber
 *               - password
 *               - dob
 *               - address
 *               - country
 *               - state
 *               - zipCode
 *               - userType
 *               - investorType
 *             properties:
 *               name:
 *                 type: string
 *                 example: John Doe
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               phoneNumber:
 *                 type: string
 *                 example: "9876543210"
 *               password:
 *                 type: string
 *                 format: password
 *                 example: StrongPass!2024
 *               dob:
 *                 type: string
 *                 format: date
 *                 example: 1995-08-15
 *               address:
 *                 type: string
 *                 example: 123 Main St
 *               country:
 *                 type: string
 *                 example: Mumbai
 *               state:
 *                 type: string
 *                 example: Maharashtra
 *               zipCode:
 *                 type: integer
 *                 example: 400001
 *               userType:
 *                 type: string
 *                 enum:
 *                   - INDIVIDUAL
 *                   - BUSINESS
 *                 example: INDIVIDUAL
 *               investorType:
 *                 type: string
 *                 enum:
 *                   - RETAIL_INVESTOR
 *                   - ACCELERATE_INVESTOR
 *                 example: RETAIL_INVESTOR
 *     responses:
 *       '200':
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
 *                   type: object
 *                   nullable: true
 *                   example: null
 *                 message:
 *                   type: string
 *                   example: OTP sent to your email/phone
 *       '400':
 *         description: Bad request (validation error)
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
 *                   example: Validation error
 *       '409':
 *         description: Conflict (user already exists)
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
 *                   example: User already exists
 *       '500':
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
 *                   example: Something went wrong
 */
export async function registerInit(req, res) {
    try {
        const { name, email, phoneNumber, password, userType, investorType, username } = req.body;

        if (
            !name ||
            !email ||
            !phoneNumber ||
            !password ||
            !username ||
            !userType ||
            !investorType
        ) {
            return sendError(res, 'Missing required fields', 'Bad Request', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return sendError(res, 'User already exists', 'Conflict', 409);
        }

        // const existingPhoneNumberUser = await prisma.user.findFirst({ where: { phoneNumber } });
        // if (existingPhoneNumberUser) {
        //     return sendError(res, 'User already exists', 'Conflict', 409);
        // }

        if (!validatePassword(password)) {
            return sendError(
                res,
                'Password must be at least 12 characters long and include at least one letter, one number, and one special character',
                'Weak Password',
                400
            );
        }

        if (await validateUsername(username)) {
            return sendError(res, 'UserName already exists', 'Conflict', 409);
        }

        const phoneResult = phone(phoneNumber);
        if (!phoneResult.isValid) {
            return sendError(res, 'Invalid phone number format', 'Bad Request', 400);
        }

        const hashedPassword = await hashToken(password);
        const emailOtp = generateOTP();
        const phoneOtp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        const existingPendingUser = await prisma.pendingUserRegistration.findUnique({
            where: { email },
        });

        const role = await getDefaultRoleForUser();

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(email, emailOtp, expiresAt, 'REGISTER', timezone);
        const resultSms = await sendOTPBySms(phoneNumber, phoneOtp, expiresAt, 'REGISTER', timezone);
        console.log(resultSms);

        if (!resultEmail.success) {
            return sendError(res, 'Failed to send OTP on Email', 'Email Error', 500);
        }

        if (!resultSms.success) {
            return sendError(res, 'Failed to send OTP on SMS', 'SMS Error', 500);
        }

        await prisma.pendingUserRegistration.upsert({
            where: { email },
            update: {
                name,
                phoneNumber,
                password: hashedPassword,
                username: username.toLowerCase(),
                userType,
                investorType,
                securityQuestions: null,
                mfaSecret: null,
                roleId: existingPendingUser?.roleId || role.id,
                currentStep: 'INITIATED',
            },
            create: {
                email,
                name,
                username: username.toLowerCase(),
                phoneNumber,
                password: hashedPassword,
                userType,
                investorType,
                roleId: role.id,
            },
        });

        await prisma.$transaction([
            prisma.userOtp.upsert({
                where: {
                    email_phone_purpose_unique: {
                        email,
                        phoneNumber,
                        purpose: 'REGISTER_EMAIL',
                    },
                },
                update: {
                    code: emailOtp,
                    expiresAt,
                    createdAt: new Date(),
                },
                create: {
                    email,
                    phoneNumber,
                    code: emailOtp,
                    expiresAt,
                    purpose: 'REGISTER_EMAIL',
                },
            }),
            prisma.userOtp.upsert({
                where: {
                    email_phone_purpose_unique: {
                        email,
                        phoneNumber,
                        purpose: 'REGISTER_PHONE',
                    },
                },
                update: {
                    code: phoneOtp,
                    expiresAt,
                    createdAt: new Date(),
                },
                create: {
                    email,
                    phoneNumber,
                    code: phoneOtp,
                    expiresAt,
                    purpose: 'REGISTER_PHONE',
                },
            }),
        ]);

        return sendSuccess(res, null, 'OTP sent to your email/phone');
    } catch (err) {
        logger.error('registerInit error:', err);
        return sendError(res, err.message, 'Failed to initiate registration', 500);
    }
}

/**
 * @swagger
 * /auth/register/contact-info:
 *   put:
 *     summary: Register initial contact information
 *     description: >
 *       Stores initial user contact info (DOB, address, etc.) during registration,
 *       performs SEON fraud checks and AML screening, and returns the
 *       risk evaluation result (APPROVED, IN_REVIEW, or REJECTED/SANCTIONED).
 *     tags:
 *       - auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - dob
 *               - address
 *               - country
 *               - state
 *               - zipCode
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *               dob:
 *                 type: string
 *                 format: date
 *                 example: 1995-08-15
 *               address:
 *                 type: string
 *                 example: "123 Main St"
 *               country:
 *                 type: string
 *                 example: "India"
 *               state:
 *                 type: string
 *                 example: "Bihar"
 *               zipCode:
 *                 type: integer
 *                 example: 800001
 *               session:
 *                 type: string
 *                 example: "seon-session-id"
 *     responses:
 *       200:
 *         description: Personal info added successfully and SEON/AML checks completed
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
 *                   example: User personal info added successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     seonStatus:
 *                       type: string
 *                       enum: [APPROVED, IN_REVIEW, REJECTED]
 *                       example: APPROVED
 *                     seonMessage:
 *                       type: string
 *                       example: Your registration details have been verified successfully. Your account is approved.
 *                     seonRegisterScore:
 *                       type: integer
 *                       example: 8
 *                     amlCheckStatus:
 *                       type: string
 *                       enum: [CLEAR, RISKY, SANCTIONED, NOT_CHECKED]
 *                       example: CLEAR
 *                     amlMessage:
 *                       type: string
 *                       example: Your AML screening is clear. No compliance risks were detected.
 *
 *       400:
 *         description: Bad Request (Missing/invalid fields)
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
 *                   example: Missing required fields
 *
 *       403:
 *         description: User rejected due to SEON or AML screening
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 code:
 *                   type: string
 *                   enum: [USER_REJECTED, SANCTIONED_USER]
 *                   example: USER_REJECTED
 *                 message:
 *                   type: string
 *                   example: Your registration could not be completed due to SEON fraud evaluation.
 *
 *       500:
 *         description: Internal server error or SEON failure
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
 *                   example: Failed to initiate registration
 */
export async function registerInitContactinfo(req, res) {
    try {
        const { email, dob, address, country, state, zipCode, session } = req.body;

        // Validate required fields
        if (!email) {
            return sendError(res, "Email is required", "Bad Request", 400);
        }
        if (!dob || !address || !country || !state || !zipCode) {
            return sendError(res, "Missing required fields", "Bad Request", 400);
        }

        // Validate DOB
        const parsedDob = new Date(dob);
        if (isNaN(parsedDob.getTime())) {
            return sendError(res, "Invalid date of birth", "Bad Request", 400);
        }

        // Upsert record
        const user = await prisma.pendingUserRegistration.update({
            where: { email },
            data: {
                dob: parsedDob,
                address,
                country,
                state,
                zipCode: zipCode ? Number(zipCode) : null,
            },
        });

        const seonResult = await RegistrationChecks({
            ...(session && { session }),
            email: user.email,
            emailDomain: user.email.split('@')[1],
            phoneNumber: user.phoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.dob ? user.dob.toISOString().split('T')[0] : '',
            userCreated: user.createdAt.toISOString(),
            userCountry: user.country || '',
            userCity: user.state || '',
            userZip: user.zipCode || '',
            userStreet: user.address || '',
        });
        let amlCheckStatus = 'NOT_CHECKED';
        let seonStatus = 'NOT_CHECKED';
        let seonRegisterScore = null;

        if (!seonResult.success) {
            return sendError(res, "SEON check failed", "Failed to validate user for security checks", 500);
        }

        // ------------------------------
        // AML CHECK
        // ------------------------------
        const amlDetails = seonResult.data.aml_details;
        let seonMessage;
        let amlMessage;

        if (amlDetails) {
            if (
                amlDetails.has_watchlist_match ||
                amlDetails.has_pep_match ||
                amlDetails.has_crimelist_match
            ) {
                amlCheckStatus = "RISKY";
                amlMessage = "Your AML screening detected potential risk indicators. Your application will undergo manual review.";
            } else if (amlDetails.has_sanction_match) {
                amlCheckStatus = "SANCTIONED";
                amlMessage = "Your AML screening returned a sanctions match. Registration cannot proceed.";
            } else {
                amlCheckStatus = "CLEAR";
                amlMessage = "Your AML screening is clear. No compliance risks were detected.";
            }
        } else {
            amlCheckStatus = "NOT_CHECKED";
            amlMessage = "Your AML screening is not checked.";
        }

        // ------------------------------
        // SEON FRAUD SCORE CHECK
        // ------------------------------
        const fraudScore = seonResult.data.fraud_score;

        if (seonResult.data.state === 'APPROVE') {
            seonRegisterScore = fraudScore;
            seonStatus = "APPROVED";
            seonMessage = "Your registration details have been verified successfully. Your account is approved.";
        } else if (seonResult.data.state === 'REVIEW') {
            seonRegisterScore = fraudScore;
            seonStatus = "IN_REVIEW";
            seonMessage = "Your registration is under review due to risk indicators. Compliance team will verify manually.";
        } else {
            seonRegisterScore = fraudScore;
            seonStatus = "REJECTED";
            seonMessage = "Your registration could not be completed. Your profile has been rejected based on SEON fraud evaluation.";
        }

        // ------------------------------
        // SAVE EVERYTHING ONCE
        // ------------------------------
        await prisma.pendingUserRegistration.update({
            where: { email },
            data: {
                seonResponse: seonResult.data,
                seonRegisterScore,
                seonStatus,
                amlCheckStatus,
            },
        });

        // ------------------------------
        // ERROR CONDITIONS AFTER SAVE
        // ------------------------------
        if (amlCheckStatus === "SANCTIONED") {
            return sendError(res, "SANCTIONED_USER", amlMessage, 403);
        }

        if (seonStatus === "REJECTED") {
            return sendError(res, "USER_REJECTED", seonMessage, 403);
        }

        return sendSuccess(
            res,
            {
                seonStatus,
                seonMessage,
                amlCheckStatus,
                amlMessage,
                seonRegisterScore,
            },
            "User personal info added successfully"
        );
    } catch (err) {
        logger.error("registerInitContactinfo error:", err);
        return sendError(res, err.message, "Failed to initiate registration", 500);
    }
}

/**
 * @swagger
 * /auth/verify/{username}:
 *   get:
 *     summary: Check if a username already exists
 *     description: Validates whether a given username is already taken or available.
 *     tags:
 *       - auth
 *     parameters:
 *       - in: path
 *         name: username
 *         required: true
 *         schema:
 *           type: string
 *         description: The username to be checked for availability.
 *     responses:
 *       200:
 *         description: Username availability checked successfully.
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
 *                   example: Username available
 *                 data:
 *                   type: object
 *                   properties:
 *                     exists:
 *                       type: boolean
 *                       example: false
 *       400:
 *         description: Missing required username parameter.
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
 *                   example: Missing required fields!
 *                 error:
 *                   type: string
 *                   example: Bad Request
 *       500:
 *         description: Internal server error during username check.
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
 *                   example: Unexpected error
 *                 error:
 *                   type: string
 *                   example: Failed to check username
 */
export async function checkUsername(req, res) {
    try {
        const { username } = req.params;

        if (!username) {
            return sendError(res, "Missing required fields!", "Bad Request", 400);
        }

        const exists = await validateUsername(username);
        const message = exists ? "Username already exists" : "Username available";

        return sendSuccess(res, { exists }, message);
    } catch (err) {
        logger.error("checkUsername error:", err);
        return sendError(res, err.message || "Unexpected error", "Failed to check username", 500);
    }
}

/**
 * @swagger
 * /auth/validate-invite/{inviteToken}:
 *   get:
 *     summary: Validate and fetch pending user details using an invite token
 *     description: |
 *       Validates the given invite token, checks its role association and expiry status, and returns the pending user's details.
 *     tags:
 *       - auth
 *     parameters:
 *       - in: path
 *         name: inviteToken
 *         required: true
 *         schema:
 *           type: string
 *         description: The unique invite token sent to the user via email.
 *     responses:
 *       200:
 *         description: Pending user fetched successfully.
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
 *                   example: Pending user fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     email:
 *                       type: string
 *                       example: anshul@prospera.global
 *                     roleId:
 *                       type: string
 *                       example: cmguhwspg0000tptgaz9w8et7
 *       400:
 *         description: Missing invite token in request.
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
 *                   example: Invite token is required
 *                 error:
 *                   type: string
 *                   example: Bad Request
 *       404:
 *         description: Invalid or expired invite token, or role not found.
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
 *                   example: Invite token has expired
 *                 error:
 *                   type: string
 *                   example: Not Found
 *       500:
 *         description: Internal server error.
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
 *                   example: Unexpected error
 *                 error:
 *                   type: string
 *                   example: Failed to validateAndGetUserDetailByInviteToken
 */
export async function validateAndGetUserDetailByInviteToken(req, res) {
    try {
        const { inviteToken } = req.params;

        if (!inviteToken) {
            return sendError(res, "Invite token is required", "Bad Request", 400);
        }

        // Find pending user by invite token
        const pendingUser = await prisma.pendingUserRegistration.findFirst({
            where: { inviteToken },
            select: {
                email: true,
                roleId: true,
            },
        });

        if (!pendingUser) {
            return sendError(res, "Invalid or expired invite token", "Not Found", 404);
        }

        // Verify role existence
        const roleCheck = await prisma.role.findUnique({
            where: { id: pendingUser.roleId },
        });

        if (!roleCheck) {
            return sendError(res, "Role associated with invite not found", "Not Found", 404);
        }

        // Check invitation validity (token match, role match, and not expired)
        const checkValidity = await prisma.roleInvitation.findFirst({
            where: {
                token: inviteToken,
                roleId: pendingUser.roleId,
                expiresAt: { gt: new Date() },
            },
        });

        if (!checkValidity) {
            return sendError(res, "Invite token has expired", "Not Found", 404);
        }

        return sendSuccess(res, pendingUser, "Pending user fetched successfully");
    } catch (error) {
        logger.error("validateAndGetUserDetailByInviteToken error:", error);
        return sendError(
            res,
            error.message || "Unexpected error",
            "Failed to validateAndGetUserDetailByInviteToken",
            500
        );
    }
}

/**
 * @swagger
 * /auth/register/email/resend-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Resend registration OTP
 *     description: |
 *       Resends a registration OTP to the user's email if a pending registration exists and the request is not throttled. 
 *       If an OTP was sent recently (within 30 seconds), the request is rejected to avoid spam.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: "johndoe@example.com"
 *     responses:
 *       200:
 *         description: Email OTP resent successfully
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
 *                   example: "Email OTP resent successfully"
 *       400:
 *         description: Missing or invalid email, or email OTP already verified
 *       401:
 *         description: No pending registration found
 *       429:
 *         description: OTP sent too recently, wait before retrying
 *       500:
 *         description: Internal server error
 */

export async function resendRegisterEmailOtp(req, res) {
    try {
        const { email } = req.body;

        if (!email?.trim()) {
            return sendError(res, 'Missing Email', 'Email is required.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const pending = await prisma.pendingUserRegistration.findUnique({
            where: { email },
        });

        if (!pending) {
            return sendError(res, 'No pending registration found', 'Unauthorized', 401);
        }

        if (!['INITIATED', 'PHONE_OTP_VERIFIED'].includes(pending.currentStep)) {
            return sendError(res, 'Email OTP already verified or step skipped', 'Unauthorized', 400);
        }

        const existingOtp = await prisma.userOtp.findFirst({
            where: {
                email,
                phoneNumber: pending.phoneNumber,
                purpose: 'REGISTER_EMAIL',
            },
            orderBy: { createdAt: 'desc' },
        });

        // Throttle: Wait 30s before resending
        if (
            existingOtp &&
            new Date(existingOtp.createdAt).getTime() > Date.now() - 30 * 1000
        ) {
            return sendError(
                res,
                'OTP already sent recently',
                'Please wait 30 seconds before resending.',
                429
            );
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(email, otp, expiresAt, 'REGISTER', timezone);
        if (!resultEmail.success) {
            return sendError(res, 'Failed to send Email OTP', 'Email Error', 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email,
                    phoneNumber: pending.phoneNumber,
                    purpose: 'REGISTER_EMAIL',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email,
                phoneNumber: pending.phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'REGISTER_EMAIL',
            },
        });

        return sendSuccess(res, null, 'Email OTP resent successfully');
    } catch (err) {
        logger.error('resendRegisterEmailOtp error:', err);
        return sendError(res, err.message, 'Failed to resend Email OTP', 500);
    }
}

/**
 * @swagger
 * /auth/register/phone/resend-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Resend registration OTP
 *     description: |
 *       Resends a registration OTP to the user's email if a pending registration exists and the request is not throttled. 
 *       If an OTP was sent recently (within 30 seconds), the request is rejected to avoid spam.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: "johndoe@example.com"
 *     responses:
 *       200:
 *         description: Phone OTP resent successfully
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
 *                   example: "Phone OTP resent successfully"
 *       400:
 *         description: Missing or invalid email, no phone number found, or phone OTP already verified
 *       401:
 *         description: No pending registration found
 *       429:
 *         description: OTP sent too recently, wait before retrying
 *       500:
 *         description: Internal server error
 */
export async function resendRegisterPhoneOtp(req, res) {
    try {
        const { email } = req.body;

        if (!email?.trim()) {
            return sendError(res, 'Missing Email', 'Email is required.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const pending = await prisma.pendingUserRegistration.findUnique({
            where: { email },
        });

        if (!pending) {
            return sendError(res, 'No pending registration found', 'Unauthorized', 401);
        }

        if (!['INITIATED', 'EMAIL_OTP_VERIFIED'].includes(pending.currentStep)) {
            return sendError(res, 'Email OTP already verified or step skipped', 'Unauthorized', 400);
        }

        const phoneNumber = pending.phoneNumber;
        if (!phoneNumber) {
            return sendError(res, 'No phone number found for this registration', 'Bad Request', 400);
        }

        const existingOtp = await prisma.userOtp.findFirst({
            where: {
                email,
                phoneNumber,
                purpose: 'REGISTER_PHONE',
            },
            orderBy: { createdAt: 'desc' },
        });

        // Throttle: Wait 30s before resending
        if (
            existingOtp &&
            new Date(existingOtp.createdAt).getTime() > Date.now() - 30 * 1000
        ) {
            return sendError(
                res,
                'OTP already sent recently',
                'Please wait 30 seconds before resending.',
                429
            );
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        const resultSms = await sendOTPBySms(phoneNumber, otp, expiresAt, 'REGISTER');
        if (!resultSms.success) {
            return sendError(res, 'Failed to send Phone OTP', 'SMS Error', 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email,
                    phoneNumber,
                    purpose: 'REGISTER_PHONE',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email,
                phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'REGISTER_PHONE',
            },
        });

        return sendSuccess(res, null, 'Phone OTP resent successfully');
    } catch (err) {
        logger.error('resendRegisterPhoneOtp error:', err);
        return sendError(res, err.message, 'Failed to resend Phone OTP', 500);
    }
}

/**
 * @swagger
 * /auth/register/email/verify-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Verify registration OTP
 *     description: |
 *       Verifies the OTP sent to the user's email during the registration process. 
 *       If valid and not expired, the registration process proceeds to the next step.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - otp
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: "johndoe@example.com"
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       200:
 *         description: Email OTP verified successfully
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
 *                   example: "Email OTP verified. Please verify your phone number."
 *       400:
 *         description: Missing or invalid fields, or OTP already verified
 *       401:
 *         description: No pending registration found or invalid/expired OTP
 *       500:
 *         description: Internal server error
 */
export async function verifyRegisterEmailOtp(req, res) {
    try {
        const { email, otp } = req.body;

        if (!email?.trim() || !otp || typeof otp !== 'string') {
            return sendError(res, 'Missing Fields', 'Email and OTP are required.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const pending = await prisma.pendingUserRegistration.findUnique({ where: { email } });
        if (!pending) {
            return sendError(res, 'No pending registration found', 'Unauthorized', 401);
        }

        if (!['INITIATED', 'PHONE_OTP_VERIFIED'].includes(pending.currentStep)) {
            return sendError(res, 'Email OTP already verified or step skipped', 'Unauthorized', 400);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email,
                phoneNumber: pending.phoneNumber,
                code: otp,
                purpose: 'REGISTER_EMAIL',
                expiresAt: { gt: new Date() },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otpRecord) {
            return sendError(res, 'Invalid or expired Email OTP', 'Unauthorized', 401);
        }

        // Remove OTP so it can’t be reused
        await prisma.userOtp.delete({ where: { id: otpRecord.id } });

        // Decide next step
        const nextStep =
            pending.currentStep === 'PHONE_OTP_VERIFIED'
                ? 'OTP_VERIFIED'
                : 'EMAIL_OTP_VERIFIED';

        await prisma.pendingUserRegistration.update({
            where: { email },
            data: { currentStep: nextStep },
        });

        return sendSuccess(
            res,
            null,
            nextStep === 'OTP_VERIFIED'
                ? 'Both OTPs verified. Proceed to security questions.'
                : 'Email OTP verified. Please verify your phone number.'
        );
    } catch (err) {
        logger.error('verifyRegisterEmailOtp error:', err);
        return sendError(res, err.message, 'Email OTP verification failed', 500);
    }
}

/**
 * @swagger
 * /auth/register/phone/verify-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Verify registration OTP
 *     description: |
 *       Verifies the OTP sent to the user's phone during registration. Updates the registration step accordingly and removes the OTP so it cannot be reused.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - otp
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: "johndoe@example.com"
 *               otp:
 *                 type: string
 *                 example: "654321"
 *     responses:
 *       200:
 *         description: Phone OTP verified successfully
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
 *                   example: "Phone OTP verified. Please verify your email."
 *       400:
 *         description: Missing or invalid fields, or OTP already verified
 *       401:
 *         description: No pending registration found or invalid/expired OTP
 *       500:
 *         description: Internal server error
 */
export async function verifyRegisterPhoneOtp(req, res) {
    try {
        const { email, otp } = req.body;

        if (!email?.trim() || !otp || typeof otp !== 'string') {
            return sendError(res, 'Missing Fields', 'Email and OTP are required.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const pending = await prisma.pendingUserRegistration.findUnique({ where: { email } });
        if (!pending) {
            return sendError(res, 'No pending registration found', 'Unauthorized', 401);
        }

        if (!['INITIATED', 'EMAIL_OTP_VERIFIED'].includes(pending.currentStep)) {
            return sendError(res, 'Phone OTP already verified or step skipped', 'Unauthorized', 400);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email,
                phoneNumber: pending.phoneNumber,
                code: otp,
                purpose: 'REGISTER_PHONE',
                expiresAt: { gt: new Date() },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otpRecord) {
            return sendError(res, 'Invalid or expired Phone OTP', 'Unauthorized', 401);
        }


        const [firstName, lastName = "N/A"] = pending.name.split(" ");
        const zoho = await zohoAccountCreation({
            name: pending.name,
            firstName: firstName,
            lastName: lastName,
            email: email,
            phone: pending.phoneNumber,
        });

        if (!zoho.success) {
            return sendError(res, 'Zoho Account Creation failed', 'Unauthorized', 400);
        }

        const seonCheck = await checkFraud({
            email,
            phone: pending.phoneNumber,
            ip: req.ip,
            zohoAccountId: zoho.contactDetails.id
        });

        if (seonCheck.success && seonCheck.action === 'need_review') {
            await prisma.pendingUserRegistration.update({
                where: { email },
                data: {
                    zohoAccountId: zoho.contactDetails.id,
                    seonResponse: seonCheck.result.data,
                    seonRegisterScore: seonCheck.fraudScore,
                    userStatus: 'REVIEW'
                },
            });
        }
        else if (!seonCheck.success && seonCheck.action === 'blocked') {
            await prisma.pendingUserRegistration.update({
                where: { email },
                data: {
                    zohoAccountId: zoho.contactDetails.id,
                    seonResponse: seonCheck.result.data,
                    seonRegisterScore: seonCheck.fraudScore,
                    userStatus: 'REJECTED'
                },
            });
            return sendError(res, seonCheck.message, seonCheck.action, 400);
        }

        // Remove OTP so it can’t be reused
        await prisma.userOtp.delete({ where: { id: otpRecord.id } });

        // Decide next step
        const nextStep =
            pending.currentStep === 'EMAIL_OTP_VERIFIED'
                ? 'OTP_VERIFIED'
                : 'PHONE_OTP_VERIFIED';

        await prisma.pendingUserRegistration.update({
            where: { email },
            data: {
                currentStep: nextStep,
                zohoAccountId: zoho.contactDetails.id,
                seonResponse: seonCheck.result.data,
                userStatus: 'ACTIVE',
                seonRegisterScore: seonCheck.fraudScore
            },
        });

        return sendSuccess(
            res,
            seonCheck,
            nextStep === 'OTP_VERIFIED'
                ? 'Both OTPs verified. Proceed to security questions.'
                : 'Phone OTP verified. Please verify your email.'
        );
    } catch (err) {
        logger.error('verifyRegisterPhoneOtp error:', err);
        return sendError(res, err.message, 'Phone OTP verification failed', 500);
    }
}

/**
 * @swagger
 * /auth/register/security-questions:
 *   post:
 *     tags:
 *       - auth
 *     summary: Submit security questions
 *     description: |
 *       Submits a list of at least 3 security questions for a pending registration.
 *       Also generates a TOTP-based MFA secret and returns a QR code for app-based MFA setup.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - questions
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               questions:
 *                 type: array
 *                 minItems: 3
 *                 items:
 *                   type: object
 *                   required:
 *                     - question
 *                     - answer
 *                   properties:
 *                     question:
 *                       type: string
 *                       example: What is your pet’s name?
 *                     answer:
 *                       type: string
 *                       example: Fluffy
 *     responses:
 *       '200':
 *         description: Security questions saved and MFA QR code returned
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
 *                       example: data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...
 *                 message:
 *                   type: string
 *                   example: Security questions saved. Scan MFA QR code
 *       '400':
 *         description: Bad request (missing or insufficient questions)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: OTP not verified yet
 *       '404':
 *         description: Pending registration not found
 *       '500':
 *         description: Internal server error during question submission
 */
export async function submitSecurityQuestions(req, res) {
    try {
        const { email, questions } = req.body;

        if (!email?.trim() || !Array.isArray(questions) || questions.length < 3) {
            return sendError(res, 'At least 3 security questions are required', 'Bad Request', 400);
        }

        const record = await prisma.pendingUserRegistration.findUnique({ where: { email } });
        if (!record) {
            return sendError(res, 'Pending registration not found', 'Not Found', 404);
        }

        if (record.currentStep !== 'OTP_VERIFIED') {
            return sendError(
                res,
                'OTP verification must be completed before setting security questions',
                'Unauthorized',
                401
            );
        }

        const mfaSecret = speakeasy.generateSecret({
            name: `Prospera Investor Portal: ${email}`,
            issuer: 'Prospera Investor Portal',
        });

        const qrCode = await qrcode.toDataURL(mfaSecret.otpauth_url);

        await prisma.pendingUserRegistration.update({
            where: { email },
            data: {
                securityQuestions: questions,
                mfaSecret: mfaSecret.base32,
                currentStep: 'SECURITY_QUESTIONS_VERIFIED',
            },
        });

        return sendSuccess(res, { qrCode }, 'Security questions saved. Scan MFA QR code');
    } catch (err) {
        logger.error('submitSecurityQuestions error:', err);
        return sendError(res, err.message, 'Failed to submit security questions', 500);
    }
}

/**
 * @swagger
 * /auth/register/mfa-complete:
 *   post:
 *     tags:
 *       - auth
 *     summary: Complete MFA verification for registration
 *     description: |
 *       Verifies the TOTP-based MFA token provided by the user.
 *       The user must have already submitted security questions and scanned the MFA QR code.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - token
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               token:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       '200':
 *         description: MFA verified and registration step advanced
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
 *                   example: MFA verified. Please complete onboarding questionnaire.
 *       '400':
 *         description: MFA not set up
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Unauthorized or invalid token
 *       '404':
 *         description: Pending registration not found
 *       '500':
 *         description: Internal server error during MFA verification
 */
export async function completeMfa(req, res) {
    try {
        const { email, token } = req.body;

        const record = await prisma.pendingUserRegistration.findUnique({ where: { email } });
        if (!record) {
            return sendError(
                res,
                'No pending registration found for this email. Please start the registration process again.',
                'Pending registration not found',
                404
            );
        }

        if (record.currentStep !== 'SECURITY_QUESTIONS_VERIFIED') {
            return sendError(
                res,
                'Security questions must be completed before finalizing MFA and registration.',
                'Unauthorized',
                401
            );
        }

        if (!record.mfaSecret) {
            return sendError(
                res,
                'MFA secret not found. Please scan the QR code before completing registration.',
                'MFA not set up',
                400
            );
        }

        const verified = speakeasy.totp.verify({
            secret: record.mfaSecret,
            encoding: 'base32',
            token,
            window: 1,
        });

        if (!verified) {
            return sendError(res, 'Invalid MFA token. Please try again.', 'Unauthorized', 401);
        }

        await prisma.pendingUserRegistration.update({
            where: { email },
            data: { currentStep: 'MFA_SETUP_COMPLETED' },
        });

        return sendSuccess(res, null, 'MFA verified. Please complete onboarding questionnaire.');
    } catch (err) {
        logger.error('completeRegistration error:', err);
        return sendError(res, err.message, 'Final registration step failed', 500);
    }
}

/**
 * @swagger
 * /auth/register/complete:
 *   post:
 *     tags:
 *       - auth
 *     summary: Complete user registration with onboarding details
 *     description: |
 *       Finalizes the user registration process by submitting onboarding questionnaire details and creating the actual user.
 *       This step is allowed only after MFA setup is completed.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - employmentStatus
 *               - annualIncome
 *               - netWorth
 *               - expectedInvestedVolume
 *               - sourceOfFunds
 *               - riskTolerance
 *               - proofOfFundBankStatementUrl
 *               - proofOfFundInvestmentStatementUrl
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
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
 *                 example: INVESTOR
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
 *                 example: ABOVE_1M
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
 *                 example: INVESTMENT_RETURNS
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
 *                 example: https://cdn.prospera.global/documents/bank-proof.pdf
 *               proofOfFundInvestmentStatementUrl:
 *                 type: string
 *                 format: uri
 *                 example: https://cdn.prospera.global/documents/investment-proof.pdf
 *     responses:
 *       '200':
 *         description: User successfully registered with onboarding details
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
 *                     userId:
 *                       type: string
 *                       format: uuid
 *                       example: 3f71f4b3-2a0b-4f60-b519-b50b5e312ce9
 *                     email:
 *                       type: string
 *                       format: email
 *                       example: johndoe@example.com
 *                 message:
 *                   type: string
 *                   example: User registered successfully with onboarding details
 *       '400':
 *         description: Validation failed or missing fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Unauthorized or incorrect registration step
 *       '500':
 *         description: Server error while creating user
 */
export async function submitOnboardingQuestionnaireAndRegister(req, res) {
    try {
        const {
            email,
            employmentStatus,
            annualIncome,
            netWorth,
            expectedInvestedVolume,
            sourceOfFunds,
            riskTolerance,
            proofOfFundBankStatementUrl,
            proofOfFundInvestmentStatementUrl,
        } = req.body;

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

        if (
            !email ||
            !employmentStatus ||
            !annualIncome ||
            !netWorth ||
            !expectedInvestedVolume ||
            !sourceOfFunds ||
            !riskTolerance
        ) {
            return sendError(
                res,
                'All fields are required including proof of fund URLs',
                'Bad Request',
                400
            );
        }

        if (!allowedEmploymentStatuses.includes(employmentStatus)) {
            return sendError(res, 'Invalid employment status', 'Bad Request', 400);
        }
        if (!allowedAnnualIncomes.includes(annualIncome)) {
            return sendError(res, 'Invalid annual income', 'Bad Request', 400);
        }
        if (!allowedNetWorths.includes(netWorth)) {
            return sendError(res, 'Invalid net worth', 'Bad Request', 400);
        }
        if (!allowedInvestedVolumes.includes(expectedInvestedVolume)) {
            return sendError(res, 'Invalid expected invested volume', 'Bad Request', 400);
        }
        if (!allowedSourcesOfFunds.includes(sourceOfFunds)) {
            return sendError(res, 'Invalid source of funds', 'Bad Request', 400);
        }
        if (!allowedRiskTolerances.includes(riskTolerance)) {
            return sendError(res, 'Invalid risk tolerance', 'Bad Request', 400);
        }

        const pending = await prisma.pendingUserRegistration.findUnique({ where: { email } });
        if (!pending || pending.currentStep !== 'MFA_SETUP_COMPLETED') {
            return sendError(res, 'Registration is not ready for onboarding', 'Unauthorized', 401);
        }

        const defaultCurrency = await getDefaultPerferedCurrency();

        const user = await prisma.user.create({
            data: {
                email: pending.email,
                password: pending.password,
                roleId: pending.roleId,
                name: pending.name,
                phoneNumber: pending.phoneNumber,
                mfaSecret: pending.mfaSecret,
                userType: pending.userType,
                investorType: pending.investorType,
                preferredCurrencyId: defaultCurrency.id,
                username: pending.username.toLowerCase(),
                prosperaId: await generateProsperaId(pending.username.toLowerCase()),
                zohoAccountId: pending.zohoAccountId,
                seonRegisterScore: pending.seonRegisterScore,
                seonResponse: pending.seonResponse,
                userStatus: pending.userStatus,
                seonStatus: pending.seonStatus,
                amlCheckStatus: pending.amlCheckStatus,
                profile: {
                    create: {
                        dob: pending.dob,
                        address: pending.address,
                        country: pending.country,
                        state: pending.state,
                        zipCode: pending.zipCode,
                    },
                },
                securityQuestions: {
                    create: pending.securityQuestions.map((q) => ({
                        question: q.question,
                        answer: q.answer,
                    })),
                },
                onboardingQuestionnaire: {
                    create: {
                        employmentStatus,
                        annualIncome,
                        netWorth,
                        expectedInvestedVolume,
                        sourceOfFunds,
                        riskTolerance,
                        proofOfFundBankStatementUrl: proofOfFundBankStatementUrl || null,
                        proofOfFundInvestmentStatementUrl: proofOfFundInvestmentStatementUrl || null,
                    },
                },
            },
        });

        await prisma.pendingUserRegistration.delete({ where: { email } });

        await prisma.loginSession.create({
            data: {
                email,
                emailVerified: true,
            },
        });

        const parser = new UAParser(req.headers['user-agent']);
        const ua = parser.getResult();

        const ip = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;

        const geo = geoip.lookup(ip);
        const timeZone = geo?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

        const session = await prisma.userSession.create({
            data: {
                userId: user.id,
                device: ua.device.model || 'Unknown',
                os: ua.os.name || 'Unknown',
                browser: ua.browser.name || 'Unknown',
                location: geo ? `${geo.city}, ${geo.country}` : 'Unknown',
                ipAddress: ip,
                timeZone: timeZone,
                refreshToken: '',
                refreshTokenExp: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
                isCurrent: true,
            },
        });

        const refreshToken = generateRefreshToken(user.id, session.id);
        const hashedRefreshToken = await hashToken(refreshToken);

        await prisma.userSession.update({
            where: { id: session.id },
            data: { refreshToken: hashedRefreshToken },
        });

        const accessToken = generateAccessToken(user.id, user.roleId, timeZone, session.id);

        await prisma.user.update({
            where: { email },
            data: {
                lastLogin: new Date(),
            },
        });

        setCookie(res, 'refreshToken', refreshToken, {
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });

        setCookie(res, 'accessToken', accessToken, {
            maxAge: 15 * 60 * 1000, // 15 minutes
        });

        await createUserVault(user.id);

        // Here I am sending Welcome Email to the user 
        const welcomeEmailResult = await sendOTPByEmail(
            user.email,
            null,            // otp not needed
            null,            // expiresAt not needed
            'WELCOME',       // purpose
            null,            // timezone not required here
            user.name        // pass name here
        );

        if (!welcomeEmailResult.success) {
            console.error('Failed to send welcome email:', welcomeEmailResult.error);
        }

        return sendSuccess(
            res,
            {
                userId: user.id,
                email,
                investorType: user.investorType,
                userType: user.userType,
                auth: {
                    accessToken,
                    refreshToken,
                    timeZone,
                }
            },
            'User registered successfully with onboarding details'
        );
    } catch (error) {
        logger.error('completeRegistration error:', error);
        return sendError(res, error.message, 'Final registration step failed', 500);
    }
}

/**
 * @swagger
 * /auth/kyc/start:
 *   post:
 *     tags:
 *       - auth
 *     summary: Start KYC/KYB redirect
 *     description: >
 *       Initiates the KYC (for individuals) or KYB (for businesses) process for Accelerate Investors.
 *       Redirect URL is returned for the appropriate verification type.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *             properties:
 *               userId:
 *                 type: string
 *                 example: clxk5a4vm0000ta0dcf7w89jk
 *     responses:
 *       200:
 *         description: Redirect URL generated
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
 *                   example: "https://sumsub.com/kyc-link"
 *                 message:
 *                   type: string
 *                   example: "Redirect to KYC portal"
 *       400:
 *         description: Invalid user type or already verified
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Only Accelerate Investors can proceed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Final registration step failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function startKycRedirect(req, res) {
    try {
        const { userId } = req.user;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        if (
            user.verficationStatus === 'KYC_VERIFIED' ||
            user.verficationStatus === 'KYB_VERIFIED' ||
            user.verficationStatus === 'KYC_AND_KYB_VERIFIED'
        ) {
            return sendError(res, 'Already verified', 'Bad Request', 400);
        }

        if (user.investorType !== 'ACCELERATE_INVESTOR') {
            return sendError(res, 'Only Accelerate Investors can proceed with KYC/KYB', 'Access denied', 403);
        }

        let verificationType = '';
        let redirectUrl = '';

        if (user.userType === 'INDIVIDUAL') {
            verificationType = 'KYC';
            redirectUrl = await generateKycUrl(userId); // you need to implement this
        } else if (user.userType === 'BUSINESS') {
            verificationType = 'KYB';
            redirectUrl = await generateKybUrl(userId);
        } else {
            return sendError(res, 'Invalid user type', 'Bad Request', 400);
        }

        // Prepare profile update data
        const profileUpdateData = {
            attempts: { increment: 1 }, // ✅ increment attempt count by +1
        };

        // If user is UNVERIFIED, mark as PENDING and record start time
        if (user.verficationStatus === 'UNVERIFIED') {
            await prisma.user.update({
                where: { id: userId },
                data: {
                    verficationStatus: 'PENDING',
                    profile: {
                        update: {
                            ...profileUpdateData,
                            kycStartedAt: new Date(),
                        },
                    },
                },
            });
        } else {
            // If already PENDING or FAILED, just increment attempts
            await prisma.user.update({
                where: { id: userId },
                data: {
                    profile: {
                        update: profileUpdateData,
                    },
                },
            });
        }

        return sendSuccess(res, redirectUrl, `Redirect to ${verificationType} portal`);
    } catch (error) {
        logger.error('completeRegistration error:', error);
        return sendError(res, error.message, 'Final registration step failed', 500);
    }
}

export async function handleSumsubWebhook(req, res) {
    try {
        const event = req.body;

        const {
            externalUserId,
            reviewStatus,
            reviewResult,
            applicantType, // instead of "type"
        } = event;

        const reviewAnswer = reviewResult?.reviewAnswer;

        if (!externalUserId || !reviewStatus || !reviewAnswer) {
            return sendError(res, 'Missing fields from Sumsub webhook', 'Bad Request', 400);
        }

        if (reviewStatus !== 'completed') {
            return sendSuccess(res, null, 'No action needed (not completed)');
        }

        const user = await prisma.user.findUnique({
            where: { id: externalUserId },
            include: { profile: true },
        });

        if (!user) {
            return sendError(res, 'User not found for externalUserId', 'Not Found', 404);
        }

        const currentStatus = user.verficationStatus;
        let newStatus = null;

        if (reviewAnswer === 'GREEN') {
            if (applicantType === 'individual') {
                newStatus = currentStatus === 'KYB_VERIFIED'
                    ? 'KYC_AND_KYB_VERIFIED'
                    : 'KYC_VERIFIED';
            } else if (applicantType === 'company') {
                newStatus = currentStatus === 'KYC_VERIFIED'
                    ? 'KYC_AND_KYB_VERIFIED'
                    : 'KYB_VERIFIED';
            }
        } else {
            logger.warn(`Sumsub reviewAnswer=${reviewAnswer} for userId=${externalUserId}`);
        }

        if (newStatus) {
            await prisma.user.update({
                where: { id: externalUserId },
                data: {
                    verficationStatus: newStatus,
                },
            });
        }

        return sendSuccess(res, null, 'Webhook handled');
    } catch (error) {
        logger.error('handleSumsubWebhook error:', error);
        return sendError(res, error.message, 'Webhook handling failed', 500);
    }
}

export async function getApplicantInfom(req, res) {
    try {
        const { applicantId } = req.params;
        const user = await getApplicantInfo(applicantId);
        console.log(user);

        return sendSuccess(res, user, 'Applicant info retrieved');
    } catch (error) {

    }
}

/**
 * @swagger
 * /auth/login/init:
 *   post:
 *     tags:
 *       - auth
 *     summary: Initiate login
 *     description: |
 *       Authenticates the user with email and password, and sends a one-time password (OTP) for MFA to their email if credentials are valid.  
 *       Creates a new login session with emailVerified set to true.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: StrongPass!2024
 *     responses:
 *       '200':
 *         description: OTP sent to email after successful email/password validation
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
 *                   example: OTP sent to your email
 *       '400':
 *         description: Missing or invalid fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Invalid credentials or inactive account
 *       '500':
 *         description: Server error during login
 */
export async function loginInit(req, res) {
    try {
        const { email, password, session } = req.body;

        if (!email?.trim() || !password) {
            return sendError(
                res,
                'Missing Fields',
                'Email and password are required to login.',
                400
            );
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { email },
            include: { profile: true },
        });

        if (!user || !user.isActive) {
            return sendError(res, 'Invalid Credentials', 'Incorrect email or password', 401);
        }

        const isPasswordValid = await compareHashedToken(password, user.password);
        if (!isPasswordValid) {
            return sendError(res, 'Invalid Credentials', 'Incorrect email or password.', 401);
        }

        await prisma.loginSession.deleteMany({
            where: { email, mfaVerified: false },
        });

        await prisma.loginSession.create({
            data: {
                email,
                emailVerified: true,
            },
        });

        const seonResult = await LoginChecks({
            ...(session && { session }),
            userId: user.id,
            email: user.email,
            emailDomain: user.email.split('@')[1],
            phoneNumber: user.phoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.profile?.dob ? user.profile.dob.toISOString().split('T')[0] : '',
        }, req)

        if (!seonResult.success) {
            return sendError(res, "SEON check failed", "Failed to validate user for security checks", 500);
        }

        const fraudScore = seonResult.data.fraud_score;
        let seonStatus, seonMessage;

        if (seonResult.data.state === 'APPROVE') {
            seonStatus = "APPROVED";
            seonMessage = "Login approved. No risk indicators detected.";
        } else if (seonResult.data.state === 'REVIEW') {
            seonStatus = "IN_REVIEW";
            seonMessage = "Login flagged for review due to potential risk indicators.";
        } else {
            seonStatus = "REJECTED";
            seonMessage = "Your login attempt has been blocked based on SEON risk evaluation.";
        }

        if (seonStatus === "REJECTED") {
            return sendError(res, "LOGIN_BLOCKED", seonMessage, 403);
        }

        // const otp = generateOTP();
        // const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        // const timezone = getTimezone(req);
        // const resultEmail = await sendOTPByEmail(email, otp, expiresAt, 'LOGIN', timezone);
        // const resultSms = await sendOTPBySms(user.phoneNumber, otp, expiresAt, 'LOGIN', timezone);

        // if (!resultEmail.success && !resultSms.success) {
        //     return sendError(res, 'Failed to send OTP', 'Email/SMS Error', 500);
        // }

        // await prisma.userOtp.upsert({
        //     where: {
        //         email_phone_purpose_unique: {
        //             email,
        //             phoneNumber: user.phoneNumber,
        //             purpose: 'LOGIN',
        //         },
        //     },
        //     update: {
        //         code: otp,
        //         expiresAt,
        //         createdAt: new Date(),
        //     },
        //     create: {
        //         email,
        //         phoneNumber: user.phoneNumber,
        //         code: otp,
        //         expiresAt,
        //         purpose: 'LOGIN',
        //     },
        // });

        return sendSuccess(res, seonResult, 'Verify MFA to complete login');
    } catch (err) {
        logger.error('loginInit error:', err);
        return sendError(res, err.message, 'Login failed', 500);
    }
}

/**
 * @swagger
 * /auth/login/resend-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Resend login OTP
 *     description: |
 *       Resends the OTP for login if a valid session exists and an OTP hasn’t been sent recently (within 30 seconds).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *     responses:
 *       '200':
 *         description: OTP resent successfully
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
 *                   example: OTP resent to your email
 *       '400':
 *         description: Invalid or missing email
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: No valid login session found
 *       '429':
 *         description: Too many requests (OTP recently sent)
 *       '500':
 *         description: Server error while resending OTP
 */
export async function resendLoginOtp(req, res) {
    try {
        const { email } = req.body;

        if (!email?.trim()) {
            return sendError(res, 'Missing Email', 'Email is required.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const phoneNumber = user.phoneNumber;

        const session = await prisma.loginSession.findFirst({
            where: {
                email,
                emailVerified: true,
                otpVerified: false,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!session) {
            return sendError(
                res,
                'No valid login session found',
                'Please initiate login again.',
                401
            );
        }

        const existingOtp = await prisma.userOtp.findFirst({
            where: {
                email,
                phoneNumber,
                purpose: 'LOGIN',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (existingOtp && new Date(existingOtp.createdAt).getTime() > Date.now() - 30 * 1000) {
            return sendError(
                res,
                'OTP already sent recently',
                'Please wait 30 seconds before resending.',
                429
            );
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        const timezone = getTimezone(req);

        const resultEmail = await sendOTPByEmail(email, otp, expiresAt, 'LOGIN', timezone);
        const resultSms = await sendOTPBySms(phoneNumber, otp, expiresAt, 'LOGIN', timezone);

        if (!resultEmail.success && !resultSms.success) {
            return sendError(res, 'Failed to send OTP', 'Email/SMS Error', 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email,
                    phoneNumber,
                    purpose: 'LOGIN',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email,
                phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'LOGIN',
            },
        });

        return sendSuccess(res, null, 'OTP resent to your Email/Phone Number');
    } catch (err) {
        logger.error('resendLoginOtp error:', err);
        return sendError(res, err.message, 'Failed to resend OTP', 500);
    }
}

/**
 * @swagger
 * /auth/login/verify-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Verify login OTP
 *     description: |
 *       Verifies the OTP sent to the user's email during login. This must be done after email and password are successfully verified.  
 *       If the OTP is valid and not expired, the login session is marked as OTP verified.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - otp
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       '200':
 *         description: OTP verified successfully, proceed to MFA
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
 *                   example: OTP verified. Proceed to MFA
 *       '400':
 *         description: Missing or invalid input
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Invalid or expired OTP / Unauthorized session
 *       '500':
 *         description: Server error during OTP verification
 */
export async function verifyLoginOtp(req, res) {
    try {
        const { email, otp } = req.body;

        if (!email?.trim() || !otp || typeof otp !== 'string') {
            return sendError(res, 'Missing Fields', 'Email and otp are required to login.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const session = await prisma.loginSession.findFirst({
            where: { email },
            orderBy: { createdAt: 'desc' },
        });

        if (!session || !session.emailVerified) {
            return sendError(
                res,
                'Email/password verification not completed.',
                'Unauthorized',
                401
            );
        }

        const record = await prisma.userOtp.findFirst({
            where: {
                email,
                code: otp,
                purpose: 'LOGIN',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!record) {
            return sendError(res, 'Invalid OTP', 'Unauthorized', 401);
        }

        if (new Date(record.expiresAt).getTime() < Date.now()) {
            await prisma.userOtp.delete({ where: { id: record.id } });
            return sendError(res, 'OTP Expired', 'Please request a new OTP.', 401);
        }

        await prisma.userOtp.delete({
            where: { id: record.id },
        });

        await prisma.loginSession.update({
            where: { id: session.id },
            data: { otpVerified: true },
        });

        return sendSuccess(res, null, 'OTP verified. Proceed to MFA');
    } catch (err) {
        logger.error('verifyLoginOtp error:', err);
        return sendError(res, err.message, 'OTP verification failed', 500);
    }
}

/**
 * @swagger
 * /auth/login/mfa-verify:
 *   post:
 *     tags:
 *       - auth
 *     summary: Final login step – Verify MFA
 *     description: |
 *       Verifies the MFA TOTP token after email/password and OTP steps are successfully completed.  
 *       Returns access and refresh tokens upon successful login.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - token
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               token:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       '200':
 *         description: Login successful, tokens issued
 *         headers:
 *           Set-Cookie:
 *             description: Contains `accessToken` and `refreshToken` as HTTP-only cookies
 *             schema:
 *               type: string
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
 *                     accessToken:
 *                       type: string
 *                       example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *                     refreshToken:
 *                       type: string
 *                       example: dXNlciByZWZyZXNoIHRva2Vu...
 *                     user:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                           format: uuid
 *                           example: 1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d
 *                         email:
 *                           type: string
 *                           example: johndoe@example.com
 *                         name:
 *                           type: string
 *                           example: John Doe
 *                 message:
 *                   type: string
 *                   example: Login successful
 *       '400':
 *         description: Missing fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Unauthorized or invalid MFA token
 *       '404':
 *         description: User not found
 *       '500':
 *         description: Internal server error
 */
export async function verifyMfaAndLogin(req, res) {
    try {
        const { email, token } = req.body;

        if (!email?.trim() || !token) {
            return sendError(res, 'Missing Fields', 'Email and token are required to login.', 400);
        }

        if (!validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const session = await prisma.loginSession.findFirst({
            where: { email },
            orderBy: { createdAt: 'desc' },
        });

        if (!session) {
            return sendError(res, 'Please verify your email passsword first.', 'Unauthorized', 401);
        }

        if (session.mfaVerified) {
            return sendError(res, 'MFA already verified for this session.', 'Unauthorized', 400);
        }

        const user = await prisma.user.findUnique({
            where: { email },
            include: { profile: true },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Not Found', 404);
        }

        if (!user.mfaSecret) {
            return sendError(res, 'MFA not setup for user', 'Unauthorized', 401);
        }

        const verified = speakeasy.totp.verify({
            secret: user.mfaSecret,
            encoding: 'base32',
            token,
            window: 1,
        });

        if (!verified) {
            return sendError(res, 'Invalid MFA token', 'Unauthorized', 401);
        }

        await prisma.loginSession.update({
            where: { id: session.id },
            data: { mfaVerified: true },
        });

        const activeSessions = await prisma.userSession.findMany({
            where: {
                userId: user.id,
            },
            orderBy: {
                createdAt: 'asc',
            },
        });

        if (activeSessions.length > 7) {
            const oldestSession = activeSessions[0];
            await prisma.userSession.delete({
                where: {
                    id: oldestSession.id,
                },
            });
        }

        const parser = new UAParser(req.headers['user-agent']);
        const ua = parser.getResult();

        const ip = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;

        const geo = geoip.lookup(ip);
        const timeZone = geo?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

        const newSession = await prisma.userSession.create({
            data: {
                userId: user.id,
                device: ua.device.model || 'Unknown',
                os: ua.os.name || 'Unknown',
                browser: ua.browser.name || 'Unknown',
                location: geo ? `${geo.city}, ${geo.country}` : 'Unknown',
                ipAddress: ip,
                timeZone: timeZone,
                refreshToken: "",
                refreshTokenExp: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
                isCurrent: true,
            },
        });

        const refreshToken = generateRefreshToken(user.id, newSession.id);
        const hashedRefreshToken = await hashToken(refreshToken);

        await prisma.userSession.update({
            where: { id: newSession.id },
            data: { refreshToken: hashedRefreshToken },
        });

        const accessToken = generateAccessToken(user.id, user.roleId, timeZone, newSession.id);

        await prisma.user.update({
            where: { email },
            data: {
                lastLogin: new Date(),
            },
        });

        setCookie(res, 'refreshToken', refreshToken, {
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });

        setCookie(res, 'accessToken', accessToken, {
            maxAge: 15 * 60 * 1000, // 15 minutes
        });

        return sendSuccess(
            res,
            {
                accessToken,
                refreshToken,
                timeZone,
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                },
            },
            'Login successful',
            200
        );
    } catch (err) {
        logger.error('verifyMfaAndLogin error:', err);
        return sendError(res, err.message, 'MFA verification failed', 500);
    }
}

export async function handleGoogleCallback(req, res) {
    try {
        const user = req.user;

        const accessToken = generateAccessToken(user.id, user.roleId);
        const refreshToken = generateRefreshToken(user.id);

        setCookie(res, 'accessToken', accessToken, {
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });

        setCookie(res, 'refreshToken', refreshToken, {
            maxAge: 15 * 60 * 1000, // 15 minutes
        });

        const redirectUrl = getRedirectUrl(process.env.CLIENT_BASE_URL, '/profile');
        return res.redirect(redirectUrl);
    } catch (error) {
        logger.error('Google Callback Error:', error);
        return sendError(res, error.message, 'Internal Server Error', 500);
    }
}

/**
 * @swagger
 * /auth/register/security-questions:
 *   get:
 *     tags:
 *       - auth
 *     summary: Get random security questions for registration
 *     description: |
 *       Returns a random set of 3 security questions from the database to be answered by the user during registration.
 *     responses:
 *       '200':
 *         description: Successfully retrieved 3 security questions
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         format: uuid
 *                         example: 1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d
 *                       question:
 *                         type: string
 *                         example: What was the name of your first pet?
 *                 message:
 *                   type: string
 *                   example: Security Questions found successfully
 *       '404':
 *         description: No security questions found in the database
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Internal server error
 */
export async function getSecurityQuestionsForRegisteration(req, res) {
    try {
        const questions = await prisma.$queryRaw`
			SELECT id, question FROM "SecurityQuestion"
			ORDER BY RANDOM()
			LIMIT 3
		`;

        if (!questions || questions.length === 0) {
            logger.warn('No security questions found in the database.');
            return sendError(res, 'No security questions available', 'Not Found', 404);
        }

        return sendSuccess(res, questions, 'Security Questions found successfully', 200);
    } catch (error) {
        logger.error('getSecurityQuestionsForRegisteration Error:', error);
        return sendError(res, error.message, 'Internal Server Error', 500);
    }
}

/**
 * @swagger
 * /auth/refresh-token:
 *   get:
 *     tags:
 *       - auth
 *     summary: Refresh access token
 *     description: |
 *       Generates a new access and refresh token if the provided refresh token is valid and not expired.  
 *       The refresh token can be sent either as an HTTP-only cookie or in the `Authorization` header as a Bearer token.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: New access and refresh tokens generated
 *         headers:
 *           Set-Cookie:
 *             description: HTTP-only cookies for accessToken and refreshToken
 *             schema:
 *               type: string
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
 *                     accessToken:
 *                       type: string
 *                       example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *                     refreshToken:
 *                       type: string
 *                       example: new-refresh-token-value
 *                 message:
 *                   type: string
 *                   example: Token refreshed
 *       '401':
 *         description: Refresh token missing, invalid, expired, or mismatched
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Server error during token refresh
 */
export async function refreshAccessToken(req, res) {
    try {
        const token = await handleRefreshToken(req, res);
        return sendSuccess(res, token, 'Token refreshed', 200);
    } catch (error) {
        logger.error('refreshAccessToken Error:', error);
        return sendError(res, error.message, 'Internal Server Error', 500);
    }
}

/**
 * @swagger
 * /auth/forgot-password/init:
 *   post:
 *     tags:
 *       - auth
 *     summary: Initiate forgot password flow
 *     description: |
 *       Sends an OTP to the user's email address to begin the password reset process.  
 *       The OTP is valid for 5 minutes.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *     responses:
 *       '200':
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
 *                   type: object
 *                   nullable: true
 *                   example: null
 *                 message:
 *                   type: string
 *                   example: OTP sent to your email
 *       '400':
 *         description: Invalid or missing email
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User not found with the given email
 *       '500':
 *         description: Server error during forgot password initiation
 */
export async function forgotPasswordInit(req, res) {
    try {
        const { email } = req.body;

        if (!email || !validateEmail(email)) {
            return sendError(res, 'Invalid email', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            return sendError(res, 'No user found with this email', 'Not Found', 404);
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(email, otp, expiresAt, 'FORGOT_PASSWORD', timezone);
        const resultSms = await sendOTPBySms(user.phoneNumber, otp, expiresAt, 'FORGOT_PASSWORD', timezone);

        if (!resultEmail.success && !resultSms.success) {
            return sendError(res, 'Failed to send OTP', 'Email/SMS Error', 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'FORGOT_PASSWORD',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email,
                phoneNumber: user.phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'FORGOT_PASSWORD',
            },
        });

        return sendSuccess(res, null, 'OTP sent to your email');
    } catch (err) {
        logger.error('forgotPasswordInit error:', err);
        return sendError(res, err.message, 'Failed to initiate forgot password flow', 500);
    }
}

/**
 * @swagger
 * /auth/forgot-password/resend-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Resend forgot password OTP
 *     description: |
 *       Resends an OTP to the user's email to initiate the password reset process.  
 *       Prevents abuse by blocking requests made within 30 seconds of a previous OTP.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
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
 *                 data:
 *                   type: object
 *                   nullable: true
 *                   example: null
 *                 message:
 *                   type: string
 *                   example: OTP resent to your email
 *       400:
 *         description: Invalid email format
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: User not found with given email
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       429:
 *         description: Too many requests — OTP sent too recently
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error while resending OTP
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function resendForgotPasswordOtp(req, res) {
    try {
        const { email } = req.body;

        if (!email || !validateEmail(email)) {
            return sendError(res, 'Invalid email format', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            return sendError(res, 'No user found with this email', 'Not Found', 404);
        }

        const existingOtp = await prisma.userOtp.findFirst({
            where: {
                email,
                purpose: 'FORGOT_PASSWORD',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (
            existingOtp &&
            new Date(existingOtp.createdAt).getTime() > Date.now() - 30 * 1000
        ) {
            return sendError(
                res,
                'OTP already sent recently',
                'Please wait 30 seconds before requesting again.',
                429
            );
        }

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        const timezone = getTimezone(req);
        const resultEmail = await sendOTPByEmail(email, otp, expiresAt, 'FORGOT_PASSWORD', timezone);
        const resultSms = await sendOTPBySms(user.phoneNumber, otp, expiresAt, 'FORGOT_PASSWORD', timezone);

        if (!resultEmail.success && !resultSms.success) {
            return sendError(res, 'Failed to send OTP', 'Email/SMS Error', 500);
        }

        await prisma.userOtp.upsert({
            where: {
                email_phone_purpose_unique: {
                    email,
                    phoneNumber: user.phoneNumber,
                    purpose: 'FORGOT_PASSWORD',
                },
            },
            update: {
                code: otp,
                expiresAt,
                createdAt: new Date(),
            },
            create: {
                email,
                phoneNumber: user.phoneNumber,
                code: otp,
                expiresAt,
                purpose: 'FORGOT_PASSWORD',
            },
        });

        return sendSuccess(res, null, 'OTP resent to your email');
    } catch (err) {
        logger.error('resendForgotPasswordOtp error:', err);
        return sendError(res, err.message, 'Failed to resend OTP', 500);
    }
}

/**
 * @swagger
 * /auth/forgot-password/verify-otp:
 *   post:
 *     tags:
 *       - auth
 *     summary: Verify OTP for forgot password
 *     description: |
 *       Verifies the OTP sent during the forgot password process.  
 *       If valid and not expired, allows the user to proceed to reset their password.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - otp
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               otp:
 *                 type: string
 *                 example: "123456"
 *     responses:
 *       '200':
 *         description: OTP verified successfully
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
 *                   example: OTP verified. You can now reset your password
 *       '400':
 *         description: Invalid or missing fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Invalid or expired OTP
 *       '500':
 *         description: Server error during OTP verification
 */
export async function verifyForgotPasswordOtp(req, res) {
    try {
        const { email, otp } = req.body;

        if (!email || !otp || typeof otp !== 'string' || !validateEmail(email)) {
            return sendError(res, 'Invalid input', 'Bad Request', 400);
        }

        const user = await prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            return sendError(res, 'User not found', 'Unauthorized', 401);
        }

        const phoneNumber = user.phoneNumber;


        const record = await prisma.userOtp.findFirst({
            where: {
                email,
                phoneNumber,
                purpose: 'FORGOT_PASSWORD',
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!record) {
            return sendError(res, 'Reset Password Request not found.', 'Unauthorized', 401);
        }

        if (new Date(record.expiresAt) < new Date()) {
            await prisma.userOtp.delete({ where: { id: record.id } });
            return sendError(res, 'OTP expired', 'Unauthorized', 401);
        }

        await prisma.userOtp.delete({ where: { id: record.id } });

        return sendSuccess(res, null, 'OTP verified. You can now reset your password');
    } catch (err) {
        logger.error('verifyForgotPasswordOtp error:', err);
        return sendError(res, err.message, 'OTP verification failed', 500);
    }
}

/**
 * @swagger
 * /auth/forgot-password/reset:
 *   post:
 *     tags:
 *       - auth
 *     summary: Reset password
 *     description: |
 *       Resets the user's password after successful OTP verification during the forgot password flow.  
 *       Password must meet complexity requirements and be different from the old password.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - newPassword
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: johndoe@example.com
 *               newPassword:
 *                 type: string
 *                 example: MyN3wSecureP@ssw0rd
 *     responses:
 *       '200':
 *         description: Password reset successfully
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
 *                   example: Password reset successfully
 *       '400':
 *         description: Invalid input or weak password
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User not found
 *       '500':
 *         description: Server error during password reset
 */
export async function resetPassword(req, res) {
    try {
        const { email, newPassword } = req.body;

        if (!email || !newPassword || !validateEmail(email)) {
            return sendError(res, 'Invalid input', 'Bad Request', 400);
        }

        if (!validatePassword(newPassword)) {
            return sendError(res, 'Weak password', 'Password must be at least 12 characters long and include at least one letter, one number, and one special character.', 400);
        }

        const user = await prisma.user.findUnique({ where: { email } });

        if (!user) {
            return sendError(res, 'User not found', 'Not Found', 404);
        }

        const isSamePassword = await compareHashedToken(newPassword, user.password);
        if (isSamePassword) {
            return sendError(res, 'New password cannot be same as old password', 'Bad Request', 400);
        }

        const hashedPassword = await hashToken(newPassword);

        await prisma.user.update({
            where: { email },
            data: {
                password: hashedPassword,
            },
        });

        return sendSuccess(res, null, 'Password reset successfully');
    } catch (err) {
        logger.error('resetPassword error:', err);
        return sendError(res, err.message, 'Password reset failed', 500);
    }
}

/**
 * @swagger
 * /auth/sessions:
 *   get:
 *     summary: Get user session history
 *     description: Retrieves a list of all login sessions for the authenticated user.
 *     tags:
 *       - auth
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User sessions fetched successfully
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
 *                   example: User sessions fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/UserSession'
 *       401:
 *         description: Unauthorized – Invalid or expired token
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
export async function getUserSessions(req, res) {
    try {
        const { userId } = req.user;

        const sessions = await prisma.userSession.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
        });

        return sendSuccess(res, sessions, 'User sessions fetched successfully', 200);
    } catch (err) {
        logger.error('getUserSessions error:', err);
        return sendError(res, err.message || 'Failed to fetch sessions', 'Internal Server Error', 500);
    }
}

/**
 * @swagger
 * /auth/sessions/remove:
 *   delete:
 *     summary: Remove a user session
 *     description: Deletes a specific user session by session ID, except the currently active session.
 *     tags:
 *       - auth
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               sessionId:
 *                 type: string
 *                 example: "sess_01GZ59ZK2B6CV3TZVE6Q7GVD5V"
 *             required:
 *               - sessionId
 *     responses:
 *       200:
 *         description: Session removed successfully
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
 *                   example: Session removed successfully
 *       400:
 *         description: Missing session ID
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Unauthorized or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Attempt to delete active session or forbidden action
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Session not found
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
export async function removeUserSession(req, res) {
    try {
        const { userId } = req.user;
        const { sessionId } = req.body;

        if (!sessionId) {
            return sendError(res, 'Missing fields', 'Session ID is required', 400);
        }

        const session = await prisma.userSession.findUnique({
            where: { id: sessionId },
        });

        if (!session) {
            return sendError(res, 'Session not found', 'Invalid session ID', 404);
        }

        if (session.userId !== userId) {
            return sendError(res, 'Unauthorized', 'You do not have permission to delete this session', 403);
        }

        let refreshToken;

        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            refreshToken = authHeader.split(' ')[1];
        } else if (req.cookies && req.cookies.refreshToken) {
            refreshToken = req.cookies.refreshToken;
        }

        if (!refreshToken) {
            return sendError(res, 'Unauthorized', 'Missing refresh token', 401);
        }
        console.log(refreshToken);

        const payload = verifyRefreshToken(refreshToken);
        console.log(payload);

        if (!payload || payload.userId !== userId) {
            return sendError(res, 'Unauthorized', 'Invalid refresh token', 401);
        }

        const hashedCurrentToken = await hashToken(refreshToken);
        const currentSession = await prisma.userSession.findFirst({
            where: {
                userId,
                refreshToken: hashedCurrentToken,
            },
        });

        if (currentSession?.id === sessionId) {
            return sendError(res, 'Forbidden', 'You cannot remove your active session', 403);
        }

        await prisma.userSession.delete({
            where: { id: sessionId },
        });

        return sendSuccess(res, null, 'Session removed successfully', 200);
    } catch (err) {
        logger.error('removeUserSession error:', err);
        return sendError(res, err.message || 'Failed to remove session', 'Internal Server Error', 500);
    }
}

/**
 * @swagger
 * /auth/sessions/remove-others:
 *   delete:
 *     summary: Logout all other sessions
 *     description: Removes all user sessions except the current active one.
 *     tags:
 *       - auth
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All other sessions removed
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
 *                   example: All other sessions removed.
 *       401:
 *         description: Unauthorized - Missing or invalid refresh token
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
export async function logoutAllOtherSessions(req, res) {
    try {
        const { userId } = req.user;

        let currentRefreshToken;

        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            currentRefreshToken = authHeader.split(' ')[1];
        } else if (req.cookies && req.cookies.refreshToken) {
            currentRefreshToken = req.cookies.refreshToken;
        }

        if (!currentRefreshToken) {
            return sendError(res, 'No refresh token found', 'Unauthorized', 401);
        }

        const payload = verifyRefreshToken(currentRefreshToken);
        if (!payload || payload.userId !== userId) {
            return sendError(res, 'Invalid refresh token', 'Unauthorized', 401);
        }

        // Fetch all user sessions
        const allSessions = await prisma.userSession.findMany({
            where: { userId },
        });

        // Identify current session (using refresh token match)
        let currentSession = null;
        for (const session of allSessions) {
            const isMatch = await bcrypt.compare(currentRefreshToken, session.refreshToken);
            if (isMatch) {
                currentSession = session;
                break;
            }
        }

        if (!currentSession) {
            return sendError(res, 'Current session not found', 'Unauthorized', 401);
        }

        // Delete all sessions except current
        await prisma.userSession.deleteMany({
            where: {
                userId,
                id: { not: currentSession.id },
            },
        });

        return sendSuccess(res, null, 'All other sessions removed.', 200);
    } catch (err) {
        logger.error('logoutAllOtherSessions error:', err);
        return sendError(res, err.message, 'Failed to logout other sessions', 500);
    }
}

export async function UserRegistrationCheck(req, res) {
    try {
        const { email } = req.body;

        const user = await prisma.user.findUnique({
            where: {
                email
            },
            include: {
                profile: true
            }
        });
        if (!user) {
            return sendError(res, 'User not found', 'Not Found', 404);
        }

        const seonResult = await RegistrationChecks({
            userId: user.id,
            email: user.email,
            emailDomain: user.email.split('@')[1],
            phoneNumber: user.phoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.profile?.dob ? user.profile.dob.toISOString().split('T')[0] : '',
            userCreated: user.createdAt.toISOString(),
            userCountry: user.profile?.country || '',
            userCity: user.profile?.state || '',
            userZip: user.profile?.zipCode || '',
            userStreet: user.profile?.address || '',
        }, req);

        return sendSuccess(res, seonResult, 'User registration check completed', 200);
    } catch (error) {
        logger.error('UserRegistrationCheck Error:', error);
        return sendError(res, error.message, 'Internal Server Error', 500);
    }
}

export async function UserLoginChecks(req, res) {
    try {
        const { email } = req.body;

        const user = await prisma.user.findUnique({
            where: {
                email
            },
            include: {
                profile: true
            }
        });
        if (!user) {
            return sendError(res, 'User not found', 'Not Found', 404);
        }

        const seonResult = await LoginChecks({
            userId: user.id,
            email: user.email,
            emailDomain: user.email.split('@')[1],
            phoneNumber: user.phoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.profile?.dob ? user.profile.dob.toISOString().split('T')[0] : '',
        }, req);

        return sendSuccess(res, seonResult, 'User registration check completed', 200);
    } catch (error) {
        logger.error('UserLoginChecks Error:', error);
        return sendError(res, error.message, 'Internal Server Error', 500);
    }
}

export async function UserEditChecks(req, res) {
    try {
        const { email } = req.body;

        const user = await prisma.user.findUnique({
            where: {
                email
            },
            include: {
                profile: true
            }
        });
        if (!user) {
            return sendError(res, 'User not found', 'Not Found', 404);
        }

        const seonResult = await EditChecks({
            userId: user.id,
            email: user.email,
            emailDomain: user.email.split('@')[1],
            phoneNumber: user.phoneNumber,
            passwordHash: user.password,
            userFullname: user.name,
            username: user.username,
            userDob: user.profile?.dob ? user.profile.dob.toISOString().split('T')[0] : '',
        }, req)

        return sendSuccess(res, seonResult, 'User edit check completed', 200);

    } catch (error) {
        logger.error('UserUpdateChecks Error:', error);
        return sendError(res, error.message, 'Internal Server Error', 500);
    }
}