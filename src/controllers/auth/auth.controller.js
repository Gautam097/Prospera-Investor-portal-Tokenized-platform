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
import { generateOTP, sendOTPByEmail } from '../../utils/otp.js';

export async function registerInit(req, res) {
    try {
        const { name, email, phoneNumber, password, dob, address, city, state, zipCode } = req.body;

        if (
            !name ||
            !email ||
            !phoneNumber ||
            !password ||
            !dob ||
            !address ||
            !city ||
            !state ||
            !zipCode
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

        if (!validatePassword(password)) {
            return sendError(
                res,
                'Password must be at least 12 characters long and include at least one letter, one number, and one special character',
                'Weak Password',
                400
            );
        }

        const phoneRegex = /^[0-9]{10,15}$/;
        if (!phoneRegex.test(phoneNumber)) {
            return sendError(res, 'Invalid phone number format', 'Bad Request', 400);
        }

        const hashedPassword = await hashToken(password);
        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        await prisma.pendingUserRegistration.upsert({
            where: { email },
            update: {
                name,
                phoneNumber,
                password: hashedPassword,
                dob: new Date(dob),
                address,
                city,
                state,
                zipCode: zipCode ? Number(zipCode) : null,
                securityQuestions: null,
                mfaSecret: null,
                currentStep: 'INITIATED',
            },
            create: {
                email,
                name,
                phoneNumber,
                password: hashedPassword,
                dob: new Date(dob),
                address,
                city,
                state,
                zipCode: zipCode ? Number(zipCode) : null,
            },
        });

        const result = await sendOTPByEmail(email, otp, expiresAt, 'REGISTER');

        if (!result.success) {
            return sendError(res, 'Failed to send OTP', 'Email Error', 500);
        }

        await prisma.userOtp.create({
            data: {
                email,
                code: otp,
                purpose: 'REGISTER',
                expiresAt,
            },
        });

        return sendSuccess(res, null, 'OTP sent to your email/phone');
    } catch (err) {
        logger.error('registerInit error:', err);
        return sendError(res, err.message, 'Failed to initiate registration', 500);
    }
}

export async function verifyRegisterOtp(req, res) {
    try {
        const { email, otp } = req.body;

        if (!email?.trim() || !otp || typeof otp !== 'string') {
            return sendError(res, 'Missing Fields', 'Email and OTP are required.', 400);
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

        if (pending.currentStep !== 'INITIATED') {
            return sendError(res, 'OTP already verified or step skipped', 'Unauthorized', 400);
        }

        const otpRecord = await prisma.userOtp.findFirst({
            where: {
                email,
                code: otp,
                purpose: 'REGISTER',
                expiresAt: { gt: new Date() },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otpRecord) {
            return sendError(res, 'Invalid or expired OTP', 'Unauthorized', 401);
        }

        await prisma.userOtp.delete({
            where: { id: otpRecord.id },
        });

        await prisma.pendingUserRegistration.update({
            where: { email },
            data: { currentStep: 'OTP_VERIFIED' },
        });

        return sendSuccess(res, null, 'OTP verified. Please set security questions.');
    } catch (err) {
        logger.error('verifyOtp error:', err);
        return sendError(res, err.message, 'OTP verification failed', 500);
    }
}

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
            name: email,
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
            !riskTolerance ||
            !proofOfFundBankStatementUrl ||
            !proofOfFundInvestmentStatementUrl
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

        const user = await prisma.user.create({
            data: {
                email: pending.email,
                password: pending.password,
                role: 'USER',
                mfaSecret: pending.mfaSecret,
                profile: {
                    create: {
                        name: pending.name,
                        phoneNumber: pending.phoneNumber,
                        dob: pending.dob,
                        address: pending.address,
                        city: pending.city,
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
                        proofOfFundBankStatementUrl,
                        proofOfFundInvestmentStatementUrl,
                    },
                },
            },
        });

        await prisma.pendingUserRegistration.delete({ where: { email } });

        return sendSuccess(
            res,
            { userId: user.id, email },
            'User registered successfully with onboarding details'
        );
    } catch (error) {
        logger.error('completeRegistration error:', err);
        return sendError(res, err.message, 'Final registration step failed', 500);
    }
}

export async function loginInit(req, res) {
    try {
        const { email, password } = req.body;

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
            return sendError(res, 'Invalid email or account disabled', 'Unauthorized', 401);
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

        const otp = generateOTP();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        const result = await sendOTPByEmail(email, otp, expiresAt, 'LOGIN');

        if (!result.success) {
            return sendError(res, 'Failed to send OTP', 'Email Error', 500);
        }

        await prisma.userOtp.create({
            data: {
                email,
                code: otp,
                expiresAt,
                purpose: 'LOGIN',
            },
        });

        return sendSuccess(res, null, 'OTP sent to your email');
    } catch (err) {
        logger.error('loginInit error:', err);
        return sendError(res, err.message, 'Login failed', 500);
    }
}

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

        const record = await prisma.userOtp.findUnique({
            where: {
                email_code_purpose: {
                    email,
                    code: otp,
                    purpose: 'LOGIN',
                },
            },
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

        if (!session || !session.emailVerified || !session.otpVerified) {
            return sendError(res, 'Email/password or OTP step incomplete.', 'Unauthorized', 401);
        }

        // if (session.mfaVerified) {
        //     return sendError(res, 'MFA already verified for this session.', 'Unauthorized', 400);
        // }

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

        const accessToken = generateAccessToken(user.id, user.role);
        const refreshToken = generateRefreshToken(user.id);
        console.log(refreshToken);

        const hashedRefreshToken = await hashToken(refreshToken);
        console.log(hashedRefreshToken);

        await prisma.user.update({
            where: { email },
            data: {
                refreshToken: hashedRefreshToken,
                refreshTokenExp: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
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
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.profile?.name,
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

        const accessToken = generateAccessToken(user.id, user.role);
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
        return sendError(res, err.message, 'Internal Server Error', 500);
    }
}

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
        return sendError(res, err.message, 'Internal Server Error', 500);
    }
}

export async function refreshAccessToken(req, res) {
    try {
        let refreshToken = req.cookies?.refreshToken;

        if (!refreshToken && req.headers.authorization) {
            const authHeader = req.headers.authorization;
            if (authHeader.startsWith('Bearer ')) {
                refreshToken = authHeader.split(' ')[1];
            }
        }

        if (!refreshToken) {
            return sendError(res, 'No refresh token provided', 'Unauthorized', 401);
        }

        const decoded = verifyRefreshToken(refreshToken);
        if (!decoded) {
            return sendError(res, 'Invalid or expired refresh token', 'Unauthorized', 401);
        }

        const userId = decoded.userId;

        const user = await prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user || !user.refreshToken) {
            return sendError(res, 'User not found or not logged in', 'Unauthorized', 401);
        }

        const isValidToken = await bcrypt.compare(refreshToken, user.refreshToken);
        if (!isValidToken) {
            return sendError(res, 'Refresh token mismatch', 'Unauthorized', 401);
        }


        if (user.refreshTokenExp && new Date() > new Date(user.refreshTokenExp).getTime()) {
            return sendError(res, 'Refresh token expired', 'Unauthorized', 401);
        }

        const newAccessToken = generateAccessToken(user.id, user.role);
        const newRefreshToken = generateRefreshToken(user.id);
        const newHashedRefreshToken = await hashToken(newRefreshToken);

        await prisma.user.update({
            where: { id: user.id },
            data: {
                refreshToken: newHashedRefreshToken,
                refreshTokenExp: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
            },
        });

        setCookie(res, 'refreshToken', newRefreshToken, {
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });

        setCookie(res, 'accessToken', newAccessToken, {
            maxAge: 15 * 60 * 1000, // 15 minutes
        });

        return sendSuccess(res, {
            accessToken: newAccessToken,
            refreshToken: newRefreshToken,
        }, 'Token refreshed', 200);
    } catch (error) {
        logger.error('getSecurityQuestionsForRegisteration Error:', error);
        return sendError(res, err.message, 'Internal Server Error', 500);
    }
}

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

        const result = await sendOTPByEmail(email, otp, expiresAt, 'PASSWORD_RESET');

        if (!result.success) {
            return sendError(res, 'Failed to send OTP', 'Email Error', 500);
        }

        await prisma.userOtp.create({
            data: {
                email,
                code: otp,
                purpose: 'PASSWORD_RESET',
                expiresAt,
            },
        });

        return sendSuccess(res, null, 'OTP sent to your email');
    } catch (err) {
        logger.error('forgotPasswordInit error:', err);
        return sendError(res, err.message, 'Failed to initiate forgot password flow', 500);
    }
}

export async function verifyForgotPasswordOtp(req, res) {
    try {
        const { email, otp } = req.body;

        if (!email || !otp || typeof otp !== 'string' || !validateEmail(email)) {
            return sendError(res, 'Invalid input', 'Bad Request', 400);
        }

        const record = await prisma.userOtp.findUnique({
            where: {
                email_code_purpose: {
                    email,
                    code: otp,
                    purpose: 'PASSWORD_RESET',
                },
            },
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
