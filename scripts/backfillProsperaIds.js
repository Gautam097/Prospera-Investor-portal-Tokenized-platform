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

export async function createUserFiatVaultsForAllUsers() {
    try {
        // 1. Fetch all users
        const users = await prisma.user.findMany({
            select: { id: true },
        });

        // 2. Iterate over users
        for (const user of users) {
            // Check if vault already exists for this user
            const existingVault = await prisma.userFiatVault.findUnique({
                where: { userId: user.id },
            });

            // If not, create a new vault
            if (!existingVault) {
                await prisma.userFiatVault.create({
                    data: { userId: user.id },
                });
                console.log(`Vault created for user ${user.id}`);
            } else {
                console.log(`Vault already exists for user ${user.id}`);
            }
        }
        
        console.log(`Vault created for user`);
        return { success: true, message: "User fiat vaults ensured for all users" };
    } catch (error) {
        console.error("Error creating user fiat vaults:", error);
        throw new Error("Failed to create user fiat vaults for all users");
    }
}

// Run directly if executing as a script
createUserFiatVaultsForAllUsers();
// backfillProsperaIds();