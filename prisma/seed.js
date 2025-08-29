import { PrismaClient } from '@prisma/client';
import { getSupportedAssets } from '../src/services/fireblock/index.js';

const prisma = new PrismaClient();

async function seedAsset(asset) {
    const tokenCode = asset.displaySymbol; // e.g. MATIC_T
    const tokenName = asset.displayName;   // e.g. MATIC (Goerli)
    const tokenSymbol = (asset.onchain && asset.onchain.symbol) || asset.displaySymbol;
    const isDeprecated = asset.metadata && asset.metadata.deprecated === true;
    const tokenIsActive = !isDeprecated;

    // Fireblocks asset ID
    const fbAssetId = asset.legacyId;

    if (isDeprecated) {
        // ❌ Remove if exists in DB
        const existingToken = await prisma.supportedToken.findUnique({
            where: { code: tokenCode },
        });
        if (existingToken) {
            await prisma.tokenNetwork.deleteMany({ where: { tokenId: existingToken.id } });
            await prisma.supportedToken.delete({ where: { code: tokenCode } });
            console.log(`Removed deprecated asset: ${tokenCode}`);
        }
        return;
    }

    // Extract network name/symbol safely
    const networkName = asset.onchain?.name || "UNKNOWN";
    const networkCode = asset.onchain?.symbol || tokenCode;
    const networkFireblocksSuffix = asset.displaySymbol;
    const networkIsActive = tokenIsActive;

    // --- SupportedToken ---
    const token = await prisma.supportedToken.upsert({
        where: { code: tokenCode },
        update: {
            name: tokenName,
            symbol: tokenSymbol,
            logoUrl: null,
            isActive: tokenIsActive,
        },
        create: {
            code: tokenCode,
            name: tokenName,
            symbol: tokenSymbol,
            logoUrl: null,
            isActive: tokenIsActive,
        },
    });

    // --- SupportedNetwork ---
    const network = await prisma.supportedNetwork.upsert({
        where: { code: networkCode },
        update: {
            name: networkName,
            fireblocksAssetSuffix: networkFireblocksSuffix,
            logoUrl: null,
            isActive: networkIsActive,
        },
        create: {
            code: networkCode,
            name: networkName,
            fireblocksAssetSuffix: networkFireblocksSuffix,
            logoUrl: null,
            isActive: networkIsActive,
        },
    });

    // --- TokenNetwork ---
    const existingTokenNetwork = await prisma.tokenNetwork.findFirst({
        where: {
            tokenId: token.id,
            networkId: network.id,
        },
    });

    if (existingTokenNetwork) {
        await prisma.tokenNetwork.update({
            where: { id: existingTokenNetwork.id },
            data: {
                fireblocksAssetId: fbAssetId,
                isActive: tokenIsActive,
            },
        });
    } else {
        await prisma.tokenNetwork.create({
            data: {
                tokenId: token.id,
                networkId: network.id,
                fireblocksAssetId: fbAssetId,
                isActive: tokenIsActive,
            },
        });
    }

    console.log(`Seeded: ${tokenCode} on ${networkCode}`);
}

async function main() {
    // 🔹 Replace with Fireblocks SDK call:
    // const assets = await fireblocks.getSupportedAssets();
    //
    // For now assume you already have the array:
    const assets = await getSupportedAssets(); // <- your Fireblocks call

    console.log(assets);

    for (const asset of assets) {
        try {
            await seedAsset(asset);
        } catch (err) {
            console.error(`Error seeding asset ${asset.displaySymbol}:`, err.message);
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
