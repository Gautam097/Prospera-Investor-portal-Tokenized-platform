export function emitWalletNotification(userId, event, payload = {}) {
    if (!global.io) {
        console.error("Socket.IO not initialized yet");
        return;
    }

    global.io.to(`user_${userId}`).emit("wallet_event", {
        event,
        ...payload
    });

    console.log(`WS Event sent to user_${userId}: ${event}`);
}
