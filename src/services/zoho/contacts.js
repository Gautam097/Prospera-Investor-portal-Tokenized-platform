import env from "../../config/env.js";
import logger from "../../utils/winston.logger.js";
import prisma from "../../lib/prisma.js";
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
        // Step 1: Check if contact exists by email
        let contactDetails = await findContactByEmail(email);

        // Step 2: Create contact if not exists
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

        // Step 3: Check if already an end user or portal user
        try {
            const contact = await api.get(`/contacts/${contactDetails.id}`);
            const { isEndUser, isPortalUser } = contact.data;

            if (isEndUser || isPortalUser) {
                logger.info(`ℹ️ Contact ${contactDetails.id} is already an end user. Skipping invite.`);
            } else {
                // Fetch Help Center ID
                const helpCenterId = env.ZOHO_HELP_CENTER_ID;
                if (!helpCenterId) {
                    logger.error("❌ No Help Center ID found in Zoho Desk.");
                    return { success: false, error: "Help Center not configured in Zoho Desk" };
                }

                // Invite as End User
                try {
                    const invite = await api.post(
                        `/contacts/${contactDetails.id}/inviteAsEndUser`,
                        { helpCenterId }, // BODY, not headers
                        {
                            headers: {
                                orgId: env.ZOHO_ORG_ID, // must be header
                            },
                        }
                    );

                } catch (inviteErr) {
                    logger.error("❌ Zoho inviteAsEndUser error:", inviteErr.response?.data || inviteErr.message);
                    return { success: false, error: "Failed to invite user as end user" };
                }
            }
        } catch (err) {
            logger.error("❌ Zoho get contact details error:", err.response?.data || err.message);
        }

        // Step 4: Generate the contact-created template
        try {
            await createZohoContactCreatedTemplate(name, contactDetails);
        } catch (err) {
            logger.error("❌ Zoho template generation error:", err.message);
            return { success: false, error: "Failed to create Zoho contact template" };
        }

        return { success: true, contactDetails };
    } catch (err) {
        logger.error("❌ zohoAccountCreation unexpected error:", err.response?.data || err.message);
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
