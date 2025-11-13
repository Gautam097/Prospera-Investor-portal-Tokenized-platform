import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';

const accessSecret = process.env.JWT_SECRET;
const refreshSecret = process.env.JWT_REFRESH_SECRET;

export const generateAccessToken = (userId, roleId, timeZone, sessionId) => {
    return jwt.sign({ userId, roleId, timeZone, sessionId }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    });
};

export const generateRefreshToken = (userId, sessionId) => {
    return jwt.sign({ userId, sessionId }, process.env.JWT_REFRESH_SECRET, {
        expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
    });
};

export const hashToken = async (token) => {
    return await bcrypt.hash(token, 10);
};

export const compareHashedToken = async (token, hashedToken) => {
    return await bcrypt.compare(token, hashedToken);
};

export function verifyRefreshToken(token) {
    try {
        return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    } catch (err) {
        console.error('Invalid refresh token:', err.message);
        return null;
    }
}

export function setCookie(res, name, value, options = {}) {
    const isProduction = process.env.NODE_ENV !== 'development';

    const defaultOptions = {
        httpOnly: true,
        secure: isProduction, // only true in production
        sameSite: isProduction ? 'None' : 'Lax', // cross-domain in prod, normal in local
        path: '/',
        domain: isProduction ? '.prospera.global' : undefined, // omit for localhost
        maxAge: 7 * 24 * 60 * 60, // 7 days (in seconds)
    };

    const cookieOptions = { ...defaultOptions, ...options };

    res.cookie(name, value, cookieOptions);
}
