export function validateEmail(email) {
    return /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/.test(
        String(email).toLowerCase()
    );
}

export function validatePassword(password) {
    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{12,}$/;
    return passwordRegex.test(password);
}

export function getSafeIp(req) {
    // Ensure req is valid
    if (!req || typeof req !== "object") {
        return "0.0.0.0";
    }

    const headers = req.headers || {};
    let ip;
    console.log(headers["x-forwarded-for"]?.split(",")[0]?.trim());
    console.log(headreq.connection?.remoteAddress);
    console.log(req.socket?.remoteAddress);
    console.log(req.ip);

    try {
        ip =
            headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
            req.connection?.remoteAddress ||
            req.socket?.remoteAddress ||
            req.ip ||
            "0.0.0.0";
    } catch (e) {
        ip = "0.0.0.0"; // fallback on any unexpected error
    }

    // Normalize IPv6 loopback
    if (ip === "::1" || ip === "127.0.0.1") {
        return "0.0.0.0";
    }

    // Convert IPv6 mapped IPv4
    if (ip.startsWith("::ffff:")) {
        return ip.replace("::ffff:", "");
    }

    return ip || "0.0.0.0";
}
