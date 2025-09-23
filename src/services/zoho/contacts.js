import { sendEmail } from "../email/index.js";
import { createZohoContactCreatedTemplate } from "../email/templates/index.js";
import api from "./client.js";

export async function findContactByEmail(email) {
    const resp = await api.get("/contacts/search", { params: { email } });
    return resp.data?.data?.[0] || null;
}

export async function zohoAccountCreation({ name, firstName, lastName, email, phone }) {
    let contactDetails = await findContactByEmail(email);
    if (!contactDetails) {
        const newContact = await api.post("/contacts", {
            firstName,
            lastName,
            email,
            phone,
        });
        contactDetails = newContact.data;
    }

    const template = await createZohoContactCreatedTemplate(name, contactDetails);

    await sendEmail({
        to: email,
        subject: template.subject,
        textBody: template.textBody,
        htmlBody: template.htmlBody
    });

    return { success: true, contactDetails };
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
