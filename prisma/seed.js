import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    // 1. Seed Supported Currencies
    const currencies = [
        { name: 'US Dollar', code: 'USD', symbol: '$' },
        { name: 'Indian Rupee', code: 'INR', symbol: '₹' },
        { name: 'Euro', code: 'EUR', symbol: '€' },
    ];

    for (const currency of currencies) {
        const res = await prisma.supportedCurrency.upsert({
            where: { code: currency.code },
            update: {},
            create: currency,
        });
        console.log('Added/updated currency:', res);
    }

    // 2. Seed Supported Tokens
    const tokens = [
        { name: 'Prospera Token', code: 'PROSPERA', symbol: 'PSP' },
        { name: 'Tether', code: 'USDT', symbol: '₮' },
        { name: 'Bitcoin', code: 'BTC', symbol: '₿' },
    ];

    for (const token of tokens) {
        const res = await prisma.supportedToken.upsert({
            where: { code: token.code },
            update: {},
            create: token,
        });
        console.log('Added/updated token:', res);
    }

    // 3. Seed Security Questions (by question text)
    const questions = [
        {
            question: 'What is your school name?',
            maxAnswerLength: 50,
        },
        {
            question: "What was your first pet's name?",
            maxAnswerLength: 50,
        },
        {
            question: 'What was your first car name?',
            maxAnswerLength: 50,
        },
    ];

    for (const q of questions) {
        const exists = await prisma.securityQuestion.findFirst({
            where: { question: q.question },
        });

        if (!exists) {
            const newQuestion = await prisma.securityQuestion.create({
                data: q,
            });
            console.log('Added security question:', newQuestion);
        } else {
            console.log('Security question already exists:', q.question);
        }
    }
    // 4. Seed Token Prices
    const tokenPrices = [
        { tokenCode: 'PROSPERA', currencyCode: 'USD', price: 1.5 },
        { tokenCode: 'BTC', currencyCode: 'USD', price: 30000 },
        { tokenCode: 'USDT', currencyCode: 'USD', price: 1 },
    ];

    for (const tp of tokenPrices) {
        const token = await prisma.supportedToken.findUnique({ where: { code: tp.tokenCode } });
        const currency = await prisma.supportedCurrency.findUnique({ where: { code: tp.currencyCode } });

        if (token && currency) {
            const res = await prisma.tokenPrice.upsert({
                where: {
                    tokenId_quoteCurrencyId: {
                        tokenId: token.id,
                        quoteCurrencyId: currency.id,
                    },
                },
                update: { price: tp.price },
                create: {
                    tokenId: token.id,
                    quoteCurrencyId: currency.id,
                    price: tp.price,
                },
            });
            console.log(`Seeded token price: ${tp.tokenCode}/${tp.currencyCode} = ${tp.price}`);
        }
    }

    // 5. Seed Currency Prices
    const currencyPrices = [
        { currencyCode: 'INR', referenceCode: 'USD', price: 0.012 },
        { currencyCode: 'EUR', referenceCode: 'USD', price: 1.1 },
        { currencyCode: 'USD', referenceCode: 'EUR', price: 0.91 },
    ];

    for (const cp of currencyPrices) {
        const currency = await prisma.supportedCurrency.findUnique({ where: { code: cp.currencyCode } });
        const reference = await prisma.supportedCurrency.findUnique({ where: { code: cp.referenceCode } });

        if (currency && reference) {
            const res = await prisma.currencyPrice.upsert({
                where: {
                    currencyId_referenceCurrencyId: {
                        currencyId: currency.id,
                        referenceCurrencyId: reference.id,
                    },
                },
                update: { price: cp.price },
                create: {
                    currencyId: currency.id,
                    referenceCurrencyId: reference.id,
                    price: cp.price,
                },
            });
            console.log(`Seeded currency price: ${cp.currencyCode}/${cp.referenceCode} = ${cp.price}`);
        }
    }
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
