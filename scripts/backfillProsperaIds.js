import prisma from "../src/lib/prisma.js";
import { generateProsperaId } from "../src/utils/index.js";

export async function backfillProsperaIds() {
    try {
        const usersWithoutProsperaId = await prisma.user.findMany({
            where: { prosperaId: null },
        });

        console.log(`Found ${usersWithoutProsperaId.length} users without Prospera ID.`);

        for (const user of usersWithoutProsperaId) {
            await prisma.user.update({
                where: { id: user.id },
                data: { prosperaId: generateProsperaId() },
            });
            console.log(`Updated user ${user.email} with new Prospera ID.`);
        }

        console.log("Backfill complete!");
    } catch (error) {
        console.error("Failed to backfill Prospera IDs:", error.message);
    } finally {
        await prisma.$disconnect();
    }
}

// Run directly if executing as a script
backfillProsperaIds();