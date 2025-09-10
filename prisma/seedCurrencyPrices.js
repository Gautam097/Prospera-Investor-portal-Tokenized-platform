import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedCurrencyPrices() {
    try {
        // Fetch USD reference currency
        const usd = await prisma.supportedCurrency.findUnique({
            where: { code: 'USD' }
        });

        if (!usd) {
            throw new Error("USD currency not found");
        }

        // List of currencies and their USD prices
        const currencyPrices = [
            {
                code: "INR",
                price: "0.012",
            },
            {
                code: "EUR",
                price: "1.08",
            }
        ];

        for (const cp of currencyPrices) {
            const currency = await prisma.supportedCurrency.findUnique({
                where: { code: cp.code }
            });

            if (!currency) {
                console.warn(`Currency ${cp.code} not found`);
                continue;
            }

            // Upsert price record
            await prisma.currencyPrice.upsert({
                where: {
                    currencyId_referenceCurrencyId: {
                        currencyId: currency.id,
                        referenceCurrencyId: usd.id,
                    }
                },
                create: {
                    currencyId: currency.id,
                    referenceCurrencyId: usd.id,
                    price: cp.price,
                    timestamp: new Date(),
                },
                update: {
                    price: cp.price,
                    timestamp: new Date(),
                }
            });

            console.log(`Inserted/Updated price for ${cp.code}`);
        }

        console.log("Currency prices seeded successfully!");
    } catch (error) {
        console.error("Error seeding currency prices:", error);
    } finally {
        await prisma.$disconnect();
    }
}

seedCurrencyPrices();
