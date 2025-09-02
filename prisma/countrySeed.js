import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {

  await prisma.city.deleteMany();
  await prisma.state.deleteMany();
  await prisma.country.deleteMany();
  
  console.log("Seeding started...");

  // Load JSON data from dr5hn repo
  const countries = JSON.parse(fs.readFileSync(path.join(__dirname, "data/countries.json"), "utf-8"));
  const states = JSON.parse(fs.readFileSync(path.join(__dirname, "data/states.json"), "utf-8"));
  const cities = JSON.parse(fs.readFileSync(path.join(__dirname, "data/cities.json"), "utf-8"));

  // 🔹 Keep a map to track datasetId → prismaId
  const countryIdMap = new Map();
  const stateIdMap = new Map();

  // Step 1: Insert countries
  console.log("Inserting countries...");
  for (const country of countries) {
    const created = await prisma.country.create({
      data: {
        name: country.name,
        code: country.iso2,
        status: "ACTIVE",
      },
    });

    // Save mapping (datasetId → prismaId)
    countryIdMap.set(country.id.toString(), created.id);
  }

  // Step 2: Insert states
  console.log("Inserting states...");
  for (const state of states) {
    const mappedCountryId = countryIdMap.get(state.country_id.toString());
    if (!mappedCountryId) {
      console.warn(`Skipping state ${state.name} (no country found)`);
      continue;
    }

    const created = await prisma.state.create({
      data: {
        name: state.name,
        status: "ACTIVE",
        countryId: mappedCountryId, // use prismaId, not datasetId
      },
    });

    // Save mapping (datasetId → prismaId)
    stateIdMap.set(state.id.toString(), created.id);
  }

  // Step 3: Insert cities
  console.log("Inserting cities...");
  for (const city of cities) {
    const mappedStateId = stateIdMap.get(city.state_id.toString());
    if (!mappedStateId) {
      console.warn(`Skipping city ${city.name} (no state found)`);
      continue;
    }

    await prisma.city.create({
      data: {
        name: city.name,
        status: "ACTIVE",
        stateId: mappedStateId, // use prismaId
      },
    });
  }

  console.log("Seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
