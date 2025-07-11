import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import prisma from '../lib/prisma.js';
import logger from '../utils/winston.logger.js';

passport.use(
    new GoogleStrategy(
        {
            clientID: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            callbackURL: `${process.env.SERVER_BASE_URL}/auth/google/callback`,
            scope: ['profile', 'email'],
        },
        async function (accessToken, refreshToken, profile, done) {
            try {
                const email = profile.emails[0].value;

                let user = await prisma.user.findUnique({
                    where: { email },
                });

                if (!user) {
                    return done(null, false, { message: 'User creation failed' });
                }

                return done(null, user);
            } catch (error) {
                logger.error('Google Strategy Error:', error);
                return done(null, false, { message: 'Internal Server Error - Error Saving Token' });
            }
        }
    )
);

// Serialize user
passport.serializeUser((user, done) => {
    done(null, user);
});

// Deserialize user
passport.deserializeUser((user, done) => {
    done(null, user);
});
