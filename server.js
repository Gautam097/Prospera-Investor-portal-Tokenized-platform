import app from './src/app.js';
import prisma from './src/config/database.js';
import { ensureAdminVault } from './src/services/fireblock/index.js';
import logger from './src/utils/winston.logger.js';
import dotenv from 'dotenv';
import http from "http";
import { setupWebsocket } from './src/websocket/websocket.js';

dotenv.config();
const PORT = process.env.PORT || 3000;

let server; // define globally

async function startServer() {
    try {
        await prisma.$connect();
        logger.info('Connected to the database with Prisma');
        await ensureAdminVault();
        logger.info('Ensured Admin Vault exists');

        const httpServer = http.createServer(app);

        // --- Initialize WebSocket Server ---
        setupWebsocket(httpServer);

        server = httpServer.listen(PORT, () => {
            logger.info(
                `Server running on port ${PORT} in ${process.env.NODE_ENV} mode: ${process.env.APP_URL}`
            );
        });
    } catch (error) {
        logger.error('Failed to connect to the database:', error);
        process.exit(1);
    }
}

startServer();

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
    logger.error('Unhandled Rejection:', err);
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    } else {
        process.exit(1);
    }
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception:', err);
    process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully');
    if (server) {
        server.close(() => {
            logger.info('Process terminated');
        });
    }
});
