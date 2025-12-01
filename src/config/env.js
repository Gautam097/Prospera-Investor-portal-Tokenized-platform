import dotenv from 'dotenv';

dotenv.config();

const env = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: process.env.PORT || 3000,
    APP_URL: 'https://devinvestor.prospera.global/dashboard',
    CLIENT_BASE_URL: 'https://devinvestor.prospera.global',
    JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key',
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
    DATABASE_URL: process.env.DATABASE_URL,
    REDIS_URL: process.env.REDIS_URL,
    ZOHO_REFRESH_TOKEN: process.env.ZOHO_REFRESH_TOKEN,
    ZOHO_CLIENT_ID: process.env.ZOHO_CLIENT_ID,
    ZOHO_CLIENT_SECRET: process.env.ZOHO_CLIENT_SECRET,
    ZOHO_ACCESS_TOKEN: process.env.ZOHO_ACCESS_TOKEN,
    ZOHO_ORG_ID: process.env.ZOHO_ORG_ID,
    ZOHO_DESK_BASE_URL: process.env.ZOHO_DESK_BASE_URL,
    ZOHO_HELP_CENTER_ID: process.env.ZOHO_HELP_CENTER_ID,
    ZOHO_DEPRTS:{
        SEON_REGISTER_DEPRT: "",
    },
    SEON_API_KEY: process.env.SEON_API_KEY,
    SEON_API_URL: "https://api.us-east-1-main.seon.io/SeonRestService",
    PROSPERA_TOKEN_CODE: "PUSD",
    PROSPERA_NETWORK_CODE: "PUSD",
    DEFAULT_CURRENCY: "USD",
    ACTIVE_BANK_CODE: "HSBC01",
    SUMSUB: {
        KYC_LEVEL_NAME: "prospera-investor-liveness-id-and-email",
        KYB_LEVEL_NAME: "basic-kyb-level",
    },
    CURRENCY_ISSUING_PORTAL: {
        APP_URL: 'https://devcip.prospera.global/verifying-profile',
    },
    ADMIN_PORTAL: {
        APP_URL: 'https://adminstg.prospera.global/verifying-profile',
    },
    BANK_PORTAL: {
        APP_URL: 'https://bankstg.prospera.global/verifying-profile',
    },
};

export default env;
