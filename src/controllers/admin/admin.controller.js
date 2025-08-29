import prisma from '../../lib/prisma.js';
import logger from '../../utils/winston.logger.js';
import { sendError, sendSuccess } from '../../utils/sendResponse.js';

// Get Countries
export async function getCountries(req, res) {
    try {
        const countries = await prisma.country.findMany();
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

        const states = await prisma.state.findMany({ where: { countryId } });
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

export async function countryList(req, res) {
    try {
        let data = req.body;

        // Require limit and pageNo
        if (!data.limit || !data.pageNo) {
            return sendError(res, 'Required Fields', "limit and pageNo are required", 404);
        }

        // Pagination
        let pageSize = parseInt(data.limit) || 10;
        let pageNo = parseInt(data.pageNo) || 1;
        let sortByField = data.orderBy || "createdAt";   // default sort by createdAt
        let sortOrder = data.order === -1 ? "desc" : "asc";

        // Where clause
        let whereClause = {};

        // Filtering by fieldName & fieldValue
        if (data.fieldName && data.fieldValue) {
            whereClause[data.fieldName] = {
                contains: data.fieldValue,
                mode: 'insensitive'
            };
        }

        // Searching multiple fields
        if (data.search) {
            whereClause.OR = [
                { name: { contains: data.search.trim(), mode: 'insensitive' } },
                { code: { contains: data.search.trim(), mode: 'insensitive' } }
            ];
        }

        // 👇 Status filter (must match enum exactly)
        if (data.status) {
            whereClause.status = data.status.toUpperCase();
        }

        // Get total count
        let count = await prisma.country.count({
            where: whereClause
        });

        // Fetch paginated data
        let aggregateList = await prisma.country.findMany({
            where: whereClause,
            orderBy: { [sortByField]: sortOrder },
            skip: (pageNo - 1) * pageSize,
            take: pageSize,
            include: {
                states: true   // 👈 includes linked states for dropdowns
            }
        });

        if (!aggregateList.length) {
            return sendSuccess(res, { data: [], count: 0 }, "No countries found");
        }

        return sendSuccess(res, { data: aggregateList, count }, "Countries fetched successfully");

    } catch (error) {
        logger.error('countryList error:', error);
        return sendError(res, error, 'Error fetching countries');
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

export async function stateList(req, res) {
    try {
        let data = req.body;

        // Require limit and pageNo
        if (!data.limit || !data.pageNo) {
            return sendError(res, 'Required Fields', "limit and pageNo are required", 404);
        }

        // Pagination
        let pageSize = parseInt(data.limit) || 10;
        let pageNo = parseInt(data.pageNo) || 1;
        let sortByField = data.orderBy || "createdAt";   // default sort by createdAt
        let sortOrder = data.order === -1 ? "desc" : "asc";

        // Where clause
        let whereClause = {};

        // Filtering by fieldName & fieldValue
        if (data.fieldName && data.fieldValue) {
            whereClause[data.fieldName] = {
                contains: data.fieldValue,
                mode: 'insensitive'
            };
        }

        // Searching multiple fields
        if (data.search) {
            whereClause.OR = [
                { name: { contains: data.search.trim(), mode: 'insensitive' } },
            ];
        }

        // 👇 Status filter (must match enum exactly)
        if (data.status) {
            whereClause.status = data.status.toUpperCase();
        }

        // Get total count
        let count = await prisma.state.count({
            where: whereClause
        });

        // Fetch paginated data
        let aggregateList = await prisma.state.findMany({
            where: whereClause,
            orderBy: { [sortByField]: sortOrder },
            skip: (pageNo - 1) * pageSize,
            take: pageSize,
            include: {
                // country: true,   // show country details
                cities: true     // show related cities
            }
        });

        if (!aggregateList.length) {
            return sendSuccess(res, { data: [], count: 0 }, "No states found");
        }

        return sendSuccess(res, { data: aggregateList, count }, "States fetched successfully");

    } catch (error) {
        logger.error('stateList error:', error);
        return sendError(res, error, 'Error fetching states');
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

export async function cityList(req, res) {
    try {
        let data = req.body;

        // Require limit and pageNo
        if (!data.limit || !data.pageNo) {
            return sendError(res, 'Required Fields', "limit and pageNo are required", 400);
        }

        // Pagination
        let pageSize = parseInt(data.limit) || 10;
        let pageNo = parseInt(data.pageNo) || 1;
        let sortByField = data.orderBy || "createdAt";   // default sort by createdAt
        let sortOrder = data.order === -1 ? "desc" : "asc";

        // Where clause
        let whereClause = {};

        // Filtering by fieldName & fieldValue
        if (data.fieldName && data.fieldValue) {
            whereClause[data.fieldName] = {
                contains: data.fieldValue,
                mode: 'insensitive'
            };
        }

        // Searching by city name
        if (data.search) {
            whereClause.OR = [
                { name: { contains: data.search.trim(), mode: 'insensitive' } }
            ];
        }

        // 👇 Status filter (must match enum exactly)
        if (data.status) {
            whereClause.status = data.status.toUpperCase();
        }

        // Get total count
        let count = await prisma.city.count({
            where: whereClause
        });

        // Fetch paginated data
        let aggregateList = await prisma.city.findMany({
            where: whereClause,
            orderBy: { [sortByField]: sortOrder },
            skip: (pageNo - 1) * pageSize,
            take: pageSize,
            include: {
                state: true   // 👈 correct relation (city belongs to one state)
            }
        });

        if (!aggregateList.length) {
            return sendSuccess(res, { data: [], count: 0 }, "No cities found");
        }

        return sendSuccess(res, { data: aggregateList, count }, "Cities fetched successfully");

    } catch (error) {
        logger.error('cityList error:', error);
        return sendError(res, error, 'Error fetching cities');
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



