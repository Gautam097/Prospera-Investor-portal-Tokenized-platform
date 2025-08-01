const allowedOrigins = [
    'http://localhost:3000',
    'https://devinvestor.prospera.global',
];

const corsOptions = {
    origin: true,
    credentials: true,
    optionsSuccessStatus: 200,
};

export default corsOptions;
