import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedTestTokenPrices() {
    try {
        // Get USD currency
        const usd = await prisma.supportedCurrency.findUnique({
            where: { code: 'USD' }
        });

        if (!usd) {
            throw new Error("USD currency not found");
        }

        // List of test tokens to insert prices for
        const testTokens = [
            { code: 'ETH_TEST5', price: 2000 },
            { code: 'USDC_NOBLE_TEST', price: 1 },
            { code: 'PUSD', price: 1 },
        ];

        for (const test of testTokens) {
            const token = await prisma.supportedToken.findUnique({
                where: { code: test.code }
            });

            if (!token) {
                console.warn(`Token ${test.code} not found`);
                continue;
            }

            // Insert or update TokenPrice
            await prisma.tokenPrice.upsert({
                where: {
                    tokenId_quoteCurrencyId: {
                        tokenId: token.id,
                        quoteCurrencyId: usd.id,
                    }
                },
                create: {
                    tokenId: token.id,
                    quoteCurrencyId: usd.id,
                    price: test.price,
                    timestamp: new Date(),
                },
                update: {
                    price: test.price,
                    timestamp: new Date(),
                }
            });

            console.log(`Inserted/Updated price for ${test.code}`);
        }

        console.log("Test token prices seeded successfully!");
    } catch (error) {
        console.error("Error seeding test token prices:", error);
    } finally {
        await prisma.$disconnect();
    }
}

seedTestTokenPrices();
