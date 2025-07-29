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
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
