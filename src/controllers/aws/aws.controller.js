import multer from "multer";
import fs from "fs/promises";
import logger from "../../utils/winston.logger.js";
import { sendError, sendSuccess } from "../../utils/sendResponse.js";
import { generatePresignedUrl, uploadFile } from "../../services/aws/s3.js";

const upload = multer({ dest: "uploads/" });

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
            const url = await generatePresignedUrl(key);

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
