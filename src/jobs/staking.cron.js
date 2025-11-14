import cron from "node-cron";
import { StakeWithdrawal } from "../utils/stake.utils.js";

cron.schedule("0 0 * * *", async () => {
    console.log("Running staking cron...");
    await StakeWithdrawal();
});
