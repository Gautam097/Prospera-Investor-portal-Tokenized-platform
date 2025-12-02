// src/websocket/websocket.js
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import logger from "../utils/winston.logger.js";
import env from "../config/env.js";

export function setupWebsocket(server) {
    const io = new Server(server, {
        cors: {
            origin: [
                env.CLIENT_BASE_URL,
                "http://localhost:3000",
                "http://localhost:3001",
            ],
            methods: ["GET", "POST"],
            credentials: true,
        },
        transports: ["websocket", "polling"],
        pingTimeout: 60000,
    });

    global.io = io;

    // --- Auth middleware for sockets ---
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                logger.error("Socket Auth Failed: Missing token");
                return next(new Error("Unauthorized"));
            }

            // Verify token
            let decoded;

            try {
                decoded = jwt.verify(token, env.JWT_SECRET);
            } catch (err) {
                // If token expired
                if (err.name === "TokenExpiredError") {
                    logger.warn("Socket token expired");
                    return next(new Error("TOKEN_EXPIRED"));
                }

                logger.error("Socket Auth Invalid:", err);
                return next(new Error("InvalidToken"));
            }
            const { userId, sessionId } = decoded;

            // Validate user
            const user = await prisma.user.findUnique({ where: { id: userId } });
            if (!user) {
                return next(new Error("User not found"));
            }

            if (user.userStatus === "FREEZE") {
                return next(new Error("User account is freezed"));
            }

            // Update session lastActive
            await prisma.userSession.update({
                where: { id: sessionId },
                data: { lastActive: new Date() },
            });

            // Attach info to socket
            socket.userId = userId;
            socket.sessionId = sessionId;

            // Join personal room for notifications
            socket.join(`user_${userId}`);

            next();
        } catch (err) {
            logger.error("Socket Auth Error:", err);
            next(new Error("Invalid or expired token"));
        }
    });

    // --- On connection ---
    io.on("connection", (socket) => {
        const userId = socket.userId;
        logger.info(`User connected via WebSocket: ${userId}`);

        socket.join(`user_${userId}`);

        socket.on("disconnect", () => {
            logger.info(`User disconnected: ${userId}`);
        });
    });

    return io;
}
