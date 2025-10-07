import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

/**
 * @swagger
 * /country/list:
 *   get:
 *     summary: Get list of countries
 *     description: Fetches all countries available in the system.
 *     tags:
 *       - admin
 *     responses:
 *       200:
 *         description: Countries fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Countries fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         example: "c1d2e3f4"
 *                       name:
 *                         type: string
 *                         example: "India"
 *                       code:
 *                         type: string
 *                         example: "IN"
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                         example: "2025-08-29T12:34:56.000Z"
 *                       updatedAt:
 *                         type: string
 *                         format: date-time
 *                         example: "2025-08-29T12:34:56.000Z"
 *       500:
 *         description: Error fetching countries
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Error fetching countries
 */

// Get Countries
export async function getCountries(req, res) {
    try {
        const countries = await prisma.country.findMany({
            where: {
                status: 'ACTIVE', // ✅ only active countries
            },
            orderBy: {
                name: "asc", // ✅ sort by name alphabetically
            },
        });

        return sendSuccess(res, countries, "Countries fetched successfully");
    } catch (err) {
        return sendError(res, err, "Error fetching countries");
    }
}

// Get States by Country
export async function getStates(req, res) {
    try {
        const { countryId } = req.query;
        if (!countryId) return sendError(res, "countryId is required");

        const states = await prisma.state.findMany({
            where: { countryId },
            orderBy: {
                name: "asc", // ✅ sort states alphabetically
            },
        });

        return sendSuccess(res, states, "States fetched successfully");
    } catch (err) {
        return sendError(res, err, "Error fetching states");
    }
}

// Get Cities by State
export async function getCities(req, res) {
    try {
        const { stateId } = req.query;
        if (!stateId) return sendError(res, "stateId is required");

        const cities = await prisma.city.findMany({ where: { stateId } });
        return sendSuccess(res, cities, "Cities fetched successfully");
    } catch (err) {
        return sendError(res, err, "Error fetching cities");
    }
}

export async function createCountry(req, res) {
    try {
        const { name, code } = req.body;

        // Validation
        if (!name) {
            return sendError(res, "Country name is required", "Validation Error", 400);
        }

        // Create country
        const country = await prisma.country.create({
            data: {
                name,
                code
            }
        });

        return sendSuccess(res, country, "Country created successfully");
    } catch (err) {
        console.error("Error in adding new Country:", err);
        return sendError(res, err, "Error in adding new Country");
    }
}

export const getCountryById = async (req, res) => {
    try {
        const { id } = req.params;

        // Fetch country with states
        const country = await prisma.country.findUnique({
            where: { id },
            include: {
                states: true   // fetch all related states
            }
        });

        if (!country) {
            return sendError(res, "Country not found", "Not Found", 404);
        }

        return sendSuccess(res, country, "Country fetched successfully");
    }
    catch (error) {
        return sendError(res, error, "Error fetching country by ID");
    }
};

export const editCountry = async (req, res) => {
    try {
        let data = req.body;
        const { id } = req.params;  // assuming you’re passing country id in URL param

        // Check if country exists
        let countryExist = await prisma.country.findUnique({
            where: { id }
        });

        if (!countryExist) {
            return sendError(res, "Country does not exist", "Not Found", 404);
        }

        // Update the country
        let updatedCountry = await prisma.country.update({
            where: { id },
            data: {
                ...(data.name && { name: data.name }),
                ...(data.code && { code: data.code }),
                ...(data.status && { status: data.status }),
            }
        });

        return sendSuccess(res, updatedCountry, "Country updated successfully");
    }
    catch (error) {
        logger?.error(req.logAction, "Country update error", "ERROR:" + error.message, "STACK:" + error.stack);
        error.error_description = "Country controller";
        return sendError(res, error, "Error updating country");
    }
};

export async function deleteCountry(req, res) {
    try {
        const { id } = req.params;

        // check if country exists
        const countryExist = await prisma.country.findUnique({
            where: { id }
        });

        if (!countryExist) {
            return sendError(res, "Country not found", "Not Found", 404);
        }

        // delete the country
        await prisma.country.delete({
            where: { id }
        });

        return sendSuccess(res, {}, "Country deleted successfully");
    }
    catch (err) {
        return sendError(res, err, "Error in deleting Country");
    }
}

export async function addState(req, res) {
    try {
        const { name, status, countryId } = req.body;

        // Validation
        if (!name || !countryId) {
            return sendError(res, "State name and countryId are required", "Validation Error", 400);
        }

        // Check if country exists
        const countryExists = await prisma.country.findUnique({
            where: { id: countryId }
        });

        if (!countryExists) {
            return sendError(res, "Invalid countryId", "Country not found", 404);
        }

        // Create state
        const state = await prisma.state.create({
            data: {
                name,
                status: status || "ACTIVE", // default ACTIVE
                countryId
            }
        });

        return sendSuccess(res, state, "State created successfully");

    } catch (err) {
        console.error("Error in adding new State:", err);
        return sendError(res, err, "Error in adding new State");
    }
}

export const getStateById = async (req, res) => {
    try {
        const { id } = req.params;

        // Fetch state with related country (and cities if required)
        const state = await prisma.state.findUnique({
            where: { id },
            include: {
                country: true,   // State belongs to Country
                cities: true     // if you have a City model related to State
            }
        });

        if (!state) {
            return sendError(res, "State not found", "Not Found", 404);
        }

        return sendSuccess(res, state, "State fetched successfully");

    } catch (error) {
        return sendError(res, error, "Error fetching state by ID");
    }
};

export const updateState = async (req, res) => {
    try {
        let data = req.body;
        const { id } = req.params;  // assuming you’re passing country id in URL param

        // Check if country exists
        let countryExist = await prisma.state.findUnique({
            where: { id }
        });

        if (!countryExist) {
            return sendError(res, "Country does not exist", "Not Found", 404);
        }

        // Update the country
        let updatedCountry = await prisma.state.update({
            where: { id },
            data: {
                ...(data.name && { name: data.name }),
                ...(data.status && { status: data.status }),
            }
        });

        return sendSuccess(res, updatedCountry, "Country updated successfully");
    }
    catch (error) {
        logger?.error(req.logAction, "Country update error", "ERROR:" + error.message, "STACK:" + error.stack);
        error.error_description = "Country controller";
        return sendError(res, error, "Error updating country");
    }
};

export async function deleteState(req, res) {
    try {
        const { id } = req.params;

        // check if country exists
        const countryExist = await prisma.state.findUnique({
            where: { id }
        });

        if (!countryExist) {
            return sendError(res, "State not found", "Not Found", 404);
        }

        // delete the country
        await prisma.state.delete({
            where: { id }
        });

        return sendSuccess(res, {}, "State deleted successfully");
    }
    catch (err) {
        return sendError(res, err, "Error in deleting Country");
    }
}

export async function addCity(req, res) {
    try {
        const { name, stateId } = req.body;

        // Validation
        if (!name) {
            return sendError(res, "City name is required", "Validation Error", 400);
        }
        if (!stateId) {
            return sendError(res, "State ID is required", "Validation Error", 400);
        }

        // Create city
        const city = await prisma.city.create({
            data: {
                name,
                stateId
            }
        });

        return sendSuccess(res, city, "City created successfully");
    } catch (err) {
        console.error("Error in adding new City:", err);
        return sendError(res, err, "Error in adding new City");
    }
}

export const getCityById = async (req, res) => {
    try {
        const { id } = req.params;

        // Fetch city with its state
        const city = await prisma.city.findUnique({
            where: { id },
            include: {
                state: true   // fetch related state
            }
        });

        if (!city) {
            return sendError(res, "City not found", "Not Found", 404);
        }

        return sendSuccess(res, city, "City fetched successfully");
    } catch (error) {
        console.error("Error fetching city by ID:", error);
        return sendError(res, error, "Error fetching city by ID");
    }
};



export const updateCity = async (req, res) => {
    try {
        const { id } = req.params;  // city id from URL
        const data = req.body;

        // Check if city exists
        const cityExist = await prisma.city.findUnique({
            where: { id }
        });

        if (!cityExist) {
            return sendError(res, "City does not exist", "Not Found", 404);
        }

        // Update city
        const updatedCity = await prisma.city.update({
            where: { id },
            data: {
                ...(data.name && { name: data.name }),
                ...(data.status && { status: data.status }),
                ...(data.stateId && { stateId: data.stateId }) // allow updating state
            }
        });

        return sendSuccess(res, updatedCity, "City updated successfully");
    } catch (error) {
        logger?.error(
            req.logAction,
            "City update error",
            "ERROR:" + error.message,
            "STACK:" + error.stack
        );
        error.error_description = "City controller";
        return sendError(res, error, "Error updating city");
    }
};

export async function deleteCity(req, res) {
    try {
        const { id } = req.params;

        // Check if city exists
        const cityExist = await prisma.city.findUnique({
            where: { id }
        });

        if (!cityExist) {
            return sendError(res, "City not found", "Not Found", 404);
        }

        // Soft delete → update status to INACTIVE
        // await prisma.city.update({
        //     where: { id },
        //     data: { status: "INACTIVE" }
        // });

        await prisma.city.delete({
            where: { id }
        });

        return sendSuccess(res, {}, "City deleted successfully");
    }
    catch (err) {
        return sendError(res, err, "Error in deleting Country");
    }
}



