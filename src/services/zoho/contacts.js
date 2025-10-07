import prisma from "../../lib/prisma.js";
import { sendEmail } from "../email/index.js";
import { createZohoContactCreatedTemplate } from "../email/templates/index.js";
import api from "./client.js";

export async function findContactByEmail(email) {
    try {
        const resp = await api.get("/contacts/search", { params: { email } });
        return resp.data?.data?.[0] || null;
    } catch (err) {
        logger.error("Zoho findContactByEmail error:", err.response?.data || err.message);
        throw new Error("Failed to search Zoho contact by email");
    }
}

export async function zohoAccountCreation({ name, firstName, lastName, email, phone }) {
    try {
        // Step 1: Check if contact exists
        let contactDetails = await findContactByEmail(email);

        // Step 2: Create if not exists
        if (!contactDetails) {
            try {
                const newContact = await api.post("/contacts", {
                    firstName,
                    lastName,
                    email,
                    phone,
                });
                contactDetails = newContact.data;
            } catch (err) {
                logger.error("Zoho createContact error:", err.response?.data || err.message);
                return { success: false, error: "Failed to create Zoho contact" };
            }
        }

        // Step 3: Generate template
        let template;
        try {
            template = await createZohoContactCreatedTemplate(name, contactDetails);
        } catch (err) {
            logger.error("Zoho template generation error:", err.message);
            return { success: false, error: "Failed to create Zoho contact template" };
        }

        // Step 4: Send email
        try {
            await sendEmail({
                to: email,
                subject: template.subject,
                textBody: template.textBody,
                htmlBody: template.htmlBody,
            });
        } catch (err) {
            logger.error("Zoho contact email send error:", err.message);
            return { success: false, error: "Failed to send Zoho contact email" };
        }

        return { success: true, contactDetails };
    } catch (err) {
        logger.error("zohoAccountCreation unexpected error:", err.message);
        return { success: false, error: "Zoho account creation failed due to unexpected error" };
    }
}

export async function createTicket({ subject, departmentId, contactId, description, priority = "High", status = "Open" }) {
    const resp = await api.post("/tickets", {
        subject,
        departmentId,
        contactId,
        description,
        priority,
        status,
    });
    return resp.data;
}

export async function getOrCreateDepartment(departmentName, description = "") {
    // 1. Check if already in SystemConfig
    let config = await prisma.systemConfig.findUnique({
        where: { key: `zoho_department_${departmentName}` }
    });

    if (config) {
        return config.value; // return stored departmentId
    }

    // 2. Check if department exists in Zoho
    const data = await api.get("/departments");
    console.log(data);
    let department = data.data.find(dep => dep.name === departmentName);


    // 3. If not, create department
    if (!department) {
        const resp = await api.post("/departments", { name: departmentName, description });
        department = resp.data;
    }

    const departmentId = department.id;

    // 4. Save departmentId in SystemConfig
    await prisma.systemConfig.create({
        data: {
            key: `zoho_department_${departmentName}`,
            value: departmentId
        }
    });

    return departmentId;
}
