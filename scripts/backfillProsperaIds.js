import prisma from "../src/lib/prisma.js";
import { createUserVault } from "../src/services/fireblock/index.js";
import { generateProsperaId } from "../src/utils/index.js";

export async function backfillProsperaIds() {
    try {
        const allUsers = await prisma.user.findMany();

        console.log(`Found ${allUsers.length} users.`);

        for (const user of allUsers) {
            await prisma.user.update({
                where: { id: user.id },
                data: { prosperaId: await generateProsperaId(user.name) },
            });
            console.log(`Updated user ${user.email} with new Prospera ID.`);
        }

        console.log("Backfill complete for all users!");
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

export async function createUserVaultsForAllUsers() {
    try {
        console.log("🚀 Starting UserVault seeding...");

        // Fetch all users
        const users = await prisma.user.findMany();
        console.log(`📌 Total users: ${users.length}`);

        for (const user of users) {
            // Check if the user already has a vault
            const existingVault = await prisma.userVault.findFirst({
                where: { userId: user.id }
            });

            if (!existingVault) {
                console.log(`🆕 Creating vault for user: ${user.id}`);

                try {
                    await createUserVault(user.id);
                    console.log(`✅ Vault created for user: ${user.id}`);
                } catch (error) {
                    console.error(`❌ Failed to create vault for ${user.id}:`, error);
                }
            } else {
                console.log(`✔ User ${user.id} already has a vault`);
            }
        }

        console.log("🎉 Vault seeding completed!");

        return { success: true, message: "Users vaults ensured for all users" };
    } catch (error) {
        console.error("Error creating user fiat vaults:", error);
        throw new Error("Failed to create user fiat vaults for all users");
    }
}

// Run directly if executing as a script
// createUserFiatVaultsForAllUsers();
// backfillProsperaIds();
// createUserVaultsForAllUsers();