import cron from "node-cron";
import prisma from '../src/lib/prisma.js';
import { Decimal } from "@prisma/client/runtime/library.js"; // Prisma Decimal (decimal.js)

// cron.schedule("0 0 * * *", async () => { // Run every day at midnight

// cron.schedule("* * * * *", async () => { // every 1 minute (for testing)
//   console.log("Running daily staking cron...");

//   // Fetch all active stakes
//   const activeStakes = await prisma.staking.findMany({
//     where: { status: "ACTIVE" },
//   });

//   for (const stake of activeStakes) {
//     const today = new Date();
    
//     // Check if stake expired
//     if (today >= stake.stakeEndDate) {
//       // Move tokens back + interest
//       const totalReturn = stake.amountToStake + stake.accruedInterest;

//       await prisma.$transaction([
//         prisma.tokenHoldings.update({
//           where: { userId: stake.userId },
//           data: {
//             liquidTokens: { increment: totalReturn },
//             stakedTokens: { decrement: stake.amountToStake },
//           },
//         }),
//         prisma.staking.update({
//           where: { id: stake.id },
//           data: { status: "COMPLETED", redemptionDate: today },
//         }),
//       ]);

//     } else {
//       // Calculate per-day interest
//       const dailyInterest =
//         (stake.amountToStake * stake.estAPY) / 100 / 365;

//       // Update accrued interest
//       await prisma.staking.update({
//         where: { id: stake.id },
//         data: {
//           accruedInterest: { increment: dailyInterest },
//         },
//       });
//     }
//   }

//   console.log("Daily staking cron completed.");
// });

cron.schedule("0 0 * * *", async () => { // every minute (testing)
  console.log("Running staking cron...");

  const activeStakes = await prisma.staking.findMany({
    where: { status: "ACTIVE" },
  });

  for (const stake of activeStakes) {
    const now = new Date();

    // Wrap values in Decimal
    const principal = new Decimal(stake.amountToStake || 0);
    const apy = new Decimal(stake.estAPY || 0);
    const accrued = new Decimal(stake.accruedInterest || 0);

    // dailyInterest = principal * APY / 100 / 365
    const dailyInterestRaw = principal.mul(apy).div(100).div(365);

    // Round to your DB scale (10,3). If you use higher scale in DB, adjust here.
    const dailyInterest = dailyInterestRaw.toDecimalPlaces(3); 

    // New accrued interest
    const updatedAccrued = accrued.plus(dailyInterest);

    // Current value = principal + accrued
    const currentValue = principal.plus(updatedAccrued).toDecimalPlaces(3);

    // Percent gain/loss vs principal (store as 2 decimals)
    // gain% = accrued / principal * 100  (if principal is 0, keep at 0)
    const gainPercent = principal.gt(0)
      ? updatedAccrued.div(principal).mul(100).toDecimalPlaces(2)
      : new Decimal(0);

    if (now >= stake.stakeEndDate) {
      // Stake matured: move principal + accrued to liquid, reduce staked, mark completed
      await prisma.$transaction([
        prisma.tokenHoldings.update({
          where: { userId: stake.userId },
          data: {
            liquidTokens: { increment: currentValue }, // principal + accrued
            stakedTokens: { decrement: principal },
          },
        }),
        prisma.staking.update({
          where: { id: stake.id },
          data: {
            status: "COMPLETED",
            redemptionDate: now,
            // persist final numbers
            accruedInterest: updatedAccrued,
            currentValue: currentValue,
            currentProgress: gainPercent, // final % gain
          },
        }),
      ]);

      console.log(`✅ Stake ${stake.id} completed for user ${stake.userId}`);
      continue;
    }

    // Still ACTIVE: update daily values only
    await prisma.staking.update({
      where: { id: stake.id },
      data: {
        accruedInterest: updatedAccrued,
        currentValue: currentValue,
        currentProgress: gainPercent, // % gain/loss vs principal
      },
    });

    console.log(
      `↻ Stake ${stake.id} updated — accrued: ${updatedAccrued.toString()}, value: ${currentValue.toString()}, gain%: ${gainPercent.toString()}`
    );
  }

  console.log("Staking cron completed.");
});
