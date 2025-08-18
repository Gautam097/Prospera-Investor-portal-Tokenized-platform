import fs from 'fs';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

var s3 = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }
});

export const uploadToS3 = async (file, id) => {
    return new Promise(async (resolve, reject) => {
        try {
            console.log("file", file, id);
            let fileData = fs.readFileSync(file.filepath);
            // let bodyName = `${new Date().getTime()}${id}.${file.mimetype.substring(file.mimetype.lastIndexOf("/") + 1)}`;
            let bodyName = `${id}.${file.mimetype.substring(file.mimetype.lastIndexOf("/") + 1)}`;
            const putObjectCommand = new PutObjectCommand({
                Bucket: process.env.AWS_BUCKET,
                Key: bodyName,
                Body: fileData,
                ACL: 'public-read',
                ContentType: fileData.mimetype
            });
            await s3.send(putObjectCommand);
            return resolve({ location: bodyName, baseUrl: `https://${process.env.AWS_BUCKET}.s3.amazonaws.com/` });
        }
        catch (err) {
            console.log(err);
            return reject(err);
        }
    });
}