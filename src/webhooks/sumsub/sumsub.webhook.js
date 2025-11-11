import jwt from 'jsonwebtoken';
import env from "../../config/env.js";
import prisma from "../../lib/prisma.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import logger from "../../utils/winston.logger.js";
import { getBeneficiaryAndCompanyApplicants } from "../../services/sumsub/index.js";

export async function sumsubKYBWebhook(req, res) {
    try {
        const event = req.body;
        const { applicantId, type, reviewResult, externalUserId } = event;

        console.log("🔔 Received KYB webhook type:", type);
        console.log("🔔 Received KYB webhook:", event);

        const userProfile = await prisma.userProfile.findFirst({
            where: { userId: externalUserId },
        });

        if (!userProfile) {
            console.warn("⚠️ No user found for kyb:", externalUserId);
            return sendError(res, 'No user found for kyb', 'No user found for kyb', 500);
        }

        const updateData = {
            sumsubApplicantId: applicantId,
            sumsubResponse: event,
            kycStartedAt: userProfile.kycStartedAt ?? new Date(),
            verificationType: "KYB",
        };

        let userVerificationStatus = "PENDING";

        switch (type) {
            // When applicant is first created
            case "applicantCreated":
                updateData.verificationStatus = "PENDING";
                break;

            // User submitted KYB, waiting for review
            case "applicantPending":
                updateData.verificationStatus = "IN_REVIEW";
                break;

            // When review result comes back
            case "applicantReviewed":
            case "applicantWorkflowCompleted": {
                const answer = reviewResult?.reviewAnswer;
                if (answer === "GREEN") {
                    updateData.verificationStatus = "VERIFIED";
                    updateData.sumsubReviewStatus = "GREEN";
                    updateData.kycCompletedAt = new Date();
                    userVerificationStatus = "KYB_VERIFIED";
                } else if (answer === "RED") {
                    updateData.attempts = userProfile.attempts + 1;
                    updateData.verificationStatus = "REJECTED";
                    updateData.sumsubReviewStatus = "RED";
                    userVerificationStatus = "PENDING";
                } else {
                    updateData.verificationStatus = "PENDING";
                    updateData.sumsubReviewStatus = "RETRY";
                    userVerificationStatus = "PENDING";
                }
                break;
            }

            // Compliance puts on hold
            case "applicantOnHold":
                updateData.verificationStatus = "ON_HOLD";
                userVerificationStatus = "PENDING";
                break;

            // Sumsub requests more data
            case "applicantActionPending":
                updateData.verificationStatus = "ACTION_REQUIRED";
                userVerificationStatus = "PENDING";
                break;

            // User resubmitted the info
            case "applicantActionReviewed":
                updateData.verificationStatus = "IN_REVIEW";
                userVerificationStatus = "PENDING";
                break;

            // Reset case — restart KYB flow
            case "applicantReset":
                updateData.verificationStatus = "RESET";
                updateData.sumsubReviewStatus = null;
                updateData.kycCompletedAt = null;
                updateData.attempts = userProfile.attempts + 1; // each reset counts as new attempt
                userVerificationStatus = "PENDING";
                break;

            case "companyStructureChanged":
                updateData.verificationStatus = "ACTION_REQUIRED";
                updateData.sumsubReviewStatus = "COMPANY_STRUCTURE_UPDATED";
                userVerificationStatus = "PENDING";
                break;

            default:
                console.log(`Unhandled KYB event type: ${type}`);
                break;
        }

        await prisma.userProfile.update({
            where: { id: userProfile.id },
            data: updateData,
        });

        // Update User verification status
        await prisma.user.update({
            where: { id: userProfile.userId },
            data: { verficationStatus: userVerificationStatus },
        });

        console.log("KYB webhook processed for user:", event);
        return sendSuccess(res, null, 'SumSub Kyb Webhook handled');
    } catch (error) {
        logger.error('sumsubKYBWebhook error:', error);
        return sendError(res, error.message, 'Webhook handling failed', 500);
    }
}

export async function sumsubKYCWebhook(req, res) {
    try {
        const event = req.body;
        const { applicantId, type, reviewResult, externalUserId } = event;

        console.log("🔔 Received KYC webhook type:", type);
        console.log("🔔 Full KYC webhook event:", event);

        // Fetch user and profile
        const userProfile = await prisma.userProfile.findFirst({
            where: { userId: externalUserId },
            include: { user: true },
        });

        if (!userProfile) {
            console.warn("⚠️ No user found for KYC:", externalUserId);
            return sendError(res, 'No user found for KYC', 'No user found for KYC', 500);
        }

        const updateData = {
            sumsubApplicantId: applicantId,
            sumsubResponse: event,
            kycStartedAt: userProfile.kycStartedAt ?? new Date(),
            verificationType: "KYC",
        };

        let userVerificationStatus = "PENDING";

        switch (type) {
            case "applicantCreated":
                updateData.verificationStatus = "PENDING";
                break;

            case "applicantPending":
                updateData.verificationStatus = "IN_REVIEW";
                break;

            case "applicantReviewed":
            case "applicantWorkflowCompleted": {
                const answer = reviewResult?.reviewAnswer;
                if (answer === "GREEN") {
                    updateData.verificationStatus = "VERIFIED";
                    updateData.sumsubReviewStatus = "GREEN";
                    updateData.kycCompletedAt = new Date();
                    userVerificationStatus = "KYC_VERIFIED";
                } else if (answer === "RED") {
                    updateData.attempts = userProfile.attempts + 1;
                    updateData.verificationStatus = "REJECTED";
                    updateData.sumsubReviewStatus = "RED";
                    userVerificationStatus = "PENDING";
                } else {
                    updateData.verificationStatus = "PENDING";
                    updateData.sumsubReviewStatus = "RETRY";
                    userVerificationStatus = "PENDING";
                }
                break;
            }

            case "applicantOnHold":
            case "applicantAwaitingService":
            case "applicantAwaitingUser":
            case "applicantActionPending":
                updateData.verificationStatus = "ACTION_REQUIRED";
                userVerificationStatus = "PENDING";
                break;

            case "applicantActionReviewed":
                updateData.verificationStatus = "IN_REVIEW";
                userVerificationStatus = "PENDING";
                break;

            case "applicantActivated":
                updateData.verificationStatus = "ACTIVE";
                userVerificationStatus = "KYC_VERIFIED";
                break;

            case "applicantDeactivated":
                updateData.verificationStatus = "INACTIVE";
                userVerificationStatus = "PENDING";
                break;

            case "applicantReset":
                updateData.verificationStatus = "RESET";
                updateData.sumsubReviewStatus = null;
                updateData.kycCompletedAt = null;
                updateData.attempts = userProfile.attempts + 1;
                userVerificationStatus = "UNVERIFIED";
                break;

            case "applicantWorkflowFailed":
                updateData.verificationStatus = "FAILED";
                userVerificationStatus = "PENDING";
                break;

            case "applicantDeleted":
                updateData.verificationStatus = "DELETED";
                userVerificationStatus = "UNVERIFIED";
                break;

            case "applicantTagsChanged":
            case "applicantLevelChanged":
            case "applicantPersonalInfoChanged":
            case "applicantPersonalDataDeleted":
                updateData.verificationStatus = "PENDING";
                userVerificationStatus = "PENDING";
                break;

            default:
                console.log(`Unhandled KYC event type: ${type}`);
                break;
        }

        // Update the user profile
        await prisma.userProfile.update({
            where: { id: userProfile.id },
            data: updateData,
        });

        // Update the main user’s verification status
        await prisma.user.update({
            where: { id: userProfile.userId },
            data: { verficationStatus: userVerificationStatus },
        });

        console.log(`✅ KYC webhook processed for user ${externalUserId}, status: ${userVerificationStatus}`);
        return sendSuccess(res, null, 'SumSub KYC webhook handled');
    } catch (error) {
        logger.error('sumsubKYCWebhook error:', error);
        return sendError(res, error.message, 'Webhook handling failed', 500);
    }
}

export async function sumSubRedirect(req, res) {
    try {
        const { jwt: token } = req.query;
        if (!token) {
            return res.status(400).json({ error: 'Missing jwt query param' });
        }

        const decoded = jwt.decode(token);
        if (!decoded?.sub) {
            return res.status(400).json({ error: 'Invalid or missing applicantId in token' });
        }

        const applicantId = decoded.sub;
        let externalUserId = applicantId;
        console.log('🔹 Fetching applicant from Sumsub:', applicantId);

        // Handle associated-party / beneficiary flow
        if (applicantId.startsWith('beneficiary-')) {
            console.log('🔹 Beneficiary flow detected...');

            // Fetch both beneficiary and parent company data from Sumsub
            const applicantData = await getBeneficiaryAndCompanyApplicants(applicantId);
            const { beneficiary, company } = applicantData || {};

            if (beneficiary && company?.id) {
                externalUserId = company.externalUserId; // parent company applicantId
                console.log('🔹 Found parent applicantId:', externalUserId);
            } else {
                return res.status(400).json({ error: 'Parent company not found for beneficiary' });
            }
        }

        const user = await prisma.user.findUnique({
            where: { id: externalUserId },
            include: { role: true },
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        let redirectUrl = '';
        if (user?.role?.name === 'CIP') {
            redirectUrl = env.CURRENCY_ISSUSING_PORTAL.APP_URL;
        }
        else if (user?.role?.name === 'ADMIN') {
            redirectUrl = env.ADMIN_PORTAL.APP_URL;
        }
        else {
            redirectUrl = env.APP_URL
        }

        return res.redirect(302, redirectUrl);
    } catch (error) {
        logger.error('sumSubRedirect error:', error);
        return sendError(res, error.message, 'Redirect handling failed', 500);
    }
}