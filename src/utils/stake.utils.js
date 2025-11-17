import prisma from '../lib/prisma.js';
import moment from "moment";
import { getProsperaToken, getTokenNetwork, getUserWallet } from "../models/wallet.models.js";
import { Decimal } from "@prisma/client/runtime/library.js";

const weekDays = () => {
    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
}

export async function getGraphInformation(filter, year = null, search) {
    let data;

    switch (filter) {
        //  Weekly Data
        case "weekly": {
            const startOfWeek = moment().utc().startOf("week").toDate();
            const endOfWeek = moment().utc().endOf("week").toDate();

            data = await prisma.staking.groupBy({
                by: ["stakeStartDate"],
                where: {
                    status: search.status,
                    userId: search.userId,   // Filter by user
                    stakeStartDate: {
                        gte: startOfWeek,
                        lte: endOfWeek
                    }
                },
                _sum: {
                    accruedInterest: true,
                    currentValue: true
                }
            });

            return weekDays().map(day => {
                const found = data.find(d => moment(d.stakeStartDate).format("dddd") === day);
                return {
                    day,
                    accruedInterest: found?._sum.accruedInterest || 0,
                    currentValue: found?._sum.currentValue || 0
                };
            });
        }

        //  Monthly Data
        case "monthly": {
            const startDate = year
                ? moment.utc(`${year}-01-01`).startOf("year")
                : moment().utc().startOf("year");
            const endDate = startDate.clone().endOf("year");

            data = await prisma.$queryRaw`
                SELECT TO_CHAR("stakeStartDate", 'Month') as month,
                       SUM("accruedInterest") as total_interest,
                       SUM("currentValue") as total_value
                FROM "staking"
                WHERE "status" = ${search.status}::"Status"
                  AND "userId" = ${search.userId}
                  AND "stakeStartDate" BETWEEN ${startDate.toDate()} AND ${endDate.toDate()}
                GROUP BY month
                ORDER BY MIN("stakeStartDate")
            `;

            return data.map(row => ({
                month: row.month.trim(),
                accruedInterest: Number(row.total_interest) || 0,
                currentValue: Number(row.total_value) || 0
            }));
        }

        //  Yearly Data
        case "yearly": {
            const startDate = moment().utc().subtract(11, "year").startOf("year").toDate();
            const endDate = moment().utc().endOf("year").toDate();

            data = await prisma.$queryRaw`
                SELECT TO_CHAR("stakeStartDate", 'YYYY') as year,
                       SUM("accruedInterest") as total_interest,
                       SUM("currentValue") as total_value
                FROM "staking"
                WHERE "status" = ${search.status}::"Status"
                  AND "userId" = ${search.userId}
                  AND "stakeStartDate" BETWEEN ${startDate} AND ${endDate}
                GROUP BY year
                ORDER BY year
            `;

            return data.map(row => ({
                year: row.year,
                accruedInterest: Number(row.total_interest) || 0,
                currentValue: Number(row.total_value) || 0
            }));
        }
    }

    return data;
}

export async function StakeWithdrawal() {
    try {
        console.log("Running staking cron...");

        const activeStakes = await prisma.staking.findMany({
            where: { status: "ACTIVE" },
        });

        for (const stake of activeStakes) {
            const now = new Date();

            // -------------------------------------------
            // INTEREST CALCULATION BASED ON FULL CYCLES ONLY
            // -------------------------------------------
            const stakeStart = new Date(stake.stakeStartDate);

            const monthsPassed =
                (now.getFullYear() - stakeStart.getFullYear()) * 12 +
                (now.getMonth() - stakeStart.getMonth());

            const payoutPeriod = Number(stake.interestPayoutPeriod);     // e.g. 2 months
            const totalMonths = Number(stake.totalInterestPeriod);       // e.g. 4 months
            const totalInterest = Number(stake.estimatedInterests);      // e.g. 8.667

            // Completed payout cycles
            const fullCyclesCompleted = Math.floor(monthsPassed / payoutPeriod);

            let eligibleAccruedInterest = new Decimal(0);

            if (fullCyclesCompleted > 0) {
                const monthlyInterest = new Decimal(totalInterest).div(totalMonths);
                eligibleAccruedInterest =
                    new Decimal(fullCyclesCompleted)
                        .mul(payoutPeriod)
                        .mul(monthlyInterest)
                        .toDecimalPlaces(3);
            }

            const principal = new Decimal(stake.amountToStake || 0);
            const currentValue = principal.plus(eligibleAccruedInterest).toDecimalPlaces(3);

            const gainPercent =
                principal.gt(0)
                    ? eligibleAccruedInterest.div(principal).mul(100).toDecimalPlaces(2)
                    : new Decimal(0);

            // -------------------------------------------
            // 🚩 Stake has matured → auto withdrawal starts
            // -------------------------------------------
            if (now >= stake.stakeEndDate) {
                await prisma.$transaction(async (tx) => {
                    // Update token holdings
                    await tx.tokenHoldings.update({
                        where: { userId: stake.userId },
                        data: {
                            liquidTokens: { increment: currentValue },
                            stakedTokens: { decrement: principal },
                        },
                    });

                    const { token, network } = await getProsperaToken();
                    const tokenNetwork = await getTokenNetwork(token.id, network.id);
                    const userWallet = await getUserWallet(stake.userId, tokenNetwork.id);

                    if (!userWallet) {
                        console.error(`User wallet not found for user ${stake.userId}, stake ${stake.id}`);
                        throw new Error("User wallet not found");
                    }

                    const newBalance = new Decimal(userWallet.amount).add(currentValue);

                    await tx.wallet.update({
                        where: { id: userWallet.id },
                        data: { amount: newBalance.toFixed() },
                    });

                    // Mark stake as completed
                    await tx.staking.update({
                        where: { id: stake.id },
                        data: {
                            status: "COMPLETED",
                            redemptionDate: now,
                            accruedInterest: eligibleAccruedInterest.toString(),
                            currentValue: currentValue.toString(),
                            currentProgress: gainPercent.toString(),
                        },
                    });
                });

                console.log(
                    `Auto-withdrawal started for stake ${stake.id} (user ${stake.userId})`
                );
                continue;
            }

            // -------------------------------------------
            // UPDATE DAILY PROGRESS (Still ACTIVE)
            // -------------------------------------------
            await prisma.staking.update({
                where: { id: stake.id },
                data: {
                    accruedInterest: eligibleAccruedInterest.toString(),
                    currentValue: currentValue.toString(),
                    currentProgress: gainPercent.toString(),
                },
            });

            console.log(
                `↻ Stake ${stake.id} updated — accrued: ${eligibleAccruedInterest}, value: ${currentValue}, gain%: ${gainPercent}`
            );
        }

        console.log("Staking cron completed.");
    } catch (error) {
        console.error("Error in staking cron:", error);
    }
}