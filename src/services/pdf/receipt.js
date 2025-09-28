import PDFDocument from "pdfkit";
import path from "path";

/**
 * Generate Purchase Confirmation PDF
 * @param {Object} data - Dynamic data for PDF
 * @param {string} data.name - User name
 * @param {string} data.title - Main title
 * @param {string} data.description - Description text
 * @param {Array} data.rows - Table data in [label, value] format
 * @returns {Buffer} - PDF buffer
 */
export async function generatePurchasePDF(data) {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({ margin: 50 });
            const chunks = [];

            doc.on("data", (chunk) => chunks.push(chunk));
            doc.on("end", () => resolve(Buffer.concat(chunks)));

            // --------- HEADER ---------
            doc.rect(0, 0, doc.page.width, 60).fill("#184e35");

            // Add Prospera logo
            const logoPath = path.join(process.cwd(), "public", "images", "prospera-logo-white.png");
            const logoWidth = 120;
            const centerX = (doc.page.width - logoWidth) / 2;
            doc.image(logoPath, centerX, 10, { width: logoWidth });

            doc.moveDown(4);

            // --------- TITLE ---------
            if (data.title) {
                doc.fillColor("#f5a623").fontSize(22).text(data.title, { align: "center" });
                doc.moveDown(0.5);
            }

            if (data.name) {
                doc.fillColor("#000").fontSize(14).text(`Hi, ${data.name}`, { align: "center" });
                doc.moveDown(0.3);
            }

            if (data.subTitle) {
                doc.fillColor("#f5a623").fontSize(14).text(data.subTitle, { align: "center" });
                doc.moveDown(0.8);
            }

            // --------- DESCRIPTION ---------
            if (data.description) {
                const descWidth = 400;
                const descX = (doc.page.width - descWidth) / 2;
                doc.fillColor("#555")
                    .fontSize(12)
                    .text(data.description, descX, doc.y, { width: descWidth, align: "center" });
                doc.moveDown(1.5);
            }

            // --------- TABLE (Dynamic Data) ---------
            if (Array.isArray(data.rows)) {
                const tableTop = doc.y;
                const tableWidth = 300;
                const tableX = (doc.page.width - tableWidth) / 2;
                const rowHeight = 22;
                const col1Width = 100;
                const col2Width = 200;

                // Draw table border (outer rectangle)
                const tableHeight = data.rows.length * rowHeight;
                doc.lineWidth(1).strokeColor("#000");
                doc.rect(tableX, tableTop, tableWidth, tableHeight).stroke();

                // Draw horizontal lines
                data.rows.forEach((_, i) => {
                    const y = tableTop + i * rowHeight;
                    doc.moveTo(tableX, y).lineTo(tableX + tableWidth, y).stroke();
                });
                doc.moveTo(tableX, tableTop + tableHeight).lineTo(tableX + tableWidth, tableTop + tableHeight).stroke();

                // Draw vertical line between columns
                doc.moveTo(tableX + col1Width, tableTop).lineTo(tableX + col1Width, tableTop + tableHeight).stroke();

                // Fill table text (handle hyperlinks)
                data.rows.forEach(([label, value], i) => {
                    const y = tableTop + i * rowHeight + 6; // padding

                    // Column 1: label
                    doc.fontSize(12).fillColor("#000").text(label, tableX + 5, y, { width: col1Width - 10, align: "left" });

                    // Column 2: value (string or hyperlink)
                    if (typeof value === "object" && value.text && value.url) {
                        doc.fillColor("#0000EE") // typical link color
                            .text(value.text, tableX + col1Width + 5, y, {
                                width: col2Width - 10,
                                align: "left",
                                link: value.url,
                                underline: true
                            });
                    } else {
                        doc.fillColor("#000").text(value, tableX + col1Width + 5, y, { width: col2Width - 10, align: "left" });
                    }
                });
            }

            // --------- FOOTER ---------
            const footerHeight = 40;
            const footerY = doc.page.height - doc.page.margins.bottom - footerHeight;

            doc.rect(0, footerY, doc.page.width, footerHeight).fill("#184e35");

            doc.fillColor("#fff")
                .fontSize(10)
                .text(
                    "© copyright 2025 - Prospera All Rights Reserved",
                    50,
                    footerY + 15,
                    { align: "center", width: doc.page.width - 100 }
                );

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
}
