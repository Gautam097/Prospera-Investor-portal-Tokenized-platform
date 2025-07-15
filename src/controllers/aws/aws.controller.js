import multer from "multer";
import fs from "fs/promises";
import logger from "../../utils/winston.logger.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import { getObjectCdnUrl, uploadFile } from "../../services/aws/s3.js";

const upload = multer({ dest: "uploads/" });

/**
 * @swagger
 * /uploads/onboarding-questionnaire:
 *   post:
 *     tags:
 *       - auth
 *     summary: Upload onboarding questionnaire document
 *     description: |
 *       Upload a single onboarding-related document (e.g., bank statement or investment statement).  
 *       The file is stored in S3 and returns a public CDN URL.
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - file
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: The document file to upload
 *     responses:
 *       '200':
 *         description: File uploaded successfully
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
 *                     originalName:
 *                       type: string
 *                       example: "bank-statement.pdf"
 *                     mimetype:
 *                       type: string
 *                       example: "application/pdf"
 *                     key:
 *                       type: string
 *                       example: "onboarding-questionnaire-documents/bank-statement.pdf"
 *                     url:
 *                       type: string
 *                       format: uri
 *                       example: "https://cdn.prospera.global/onboarding-questionnaire-documents/bank-statement.pdf"
 *                 message:
 *                   type: string
 *                   example: File uploaded successfully.
 *       '400':
 *         description: File not provided
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Upload error or S3 failure
 */
export const uploadOnboardingQuestionnaireDocuments = [
    upload.single("file"),
    async (req, res) => {
        const file = req.file;

        if (!file) {
            logger.warn("No file provided in request.");
            return sendError(res, "Missing File", "Please upload a file.", 400);
        }

        try {
            const key = await uploadFile(file.path, file.originalname, "onboarding-questionnaire-documents");
            const url = await getObjectCdnUrl(key);

            return sendSuccess(res, {
                originalName: file.originalname,
                mimetype: file.mimetype,
                key,
                url,
            }, "File uploaded successfully.");
        } catch (error) {
            logger.error("Error uploading file to S3", { error });
            return sendError(res, "Upload Failed", "An error occurred while uploading the file.", 500);
        } finally {
            // Always clean up the temp file
            if (file?.path) {
                try {
                    await fs.unlink(file.path);
                } catch (unlinkErr) {
                    logger.warn("Failed to delete temp file", { unlinkErr });
                }
            }
        }
    },
];
