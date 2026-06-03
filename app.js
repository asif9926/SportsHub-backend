const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const Sentry = require('@sentry/node');

const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/user/user.routes');
const frameRoutes = require('./modules/frame/frame.routes');
const fanWallRoutes = require('./modules/fanwall/fanwall.routes');
const scoreRoutes = require('./modules/scores/score.routes');
const newsRoutes = require('./modules/news/news.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const tournamentRoutes = require('./modules/tournaments/tournament.routes');
const teamRoutes = require('./modules/tournaments/team.routes');
const matchRoutes = require('./modules/tournaments/match.routes');
const Visitor = require('./modules/visitor/visitor.model');
const ApiError = require('./utils/ApiError');
const xssClean = require('./middlewares/xss.middleware');

const app = express();

app.set('trust proxy', 1);

// 🔥 Phase 11 Fix: Sentry Safety Guard (লিংক ভ্যালিড না থাকলে বা খালি থাকলে ক্র্যাশ করবে না)
const isSentryEnabled = process.env.SENTRY_DSN && process.env.SENTRY_DSN.startsWith('http');

if (isSentryEnabled) {
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        tracesSampleRate: 1.0,
    });
}

// Security
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));

// CORS
const allowedOrigins = [
    process.env.FRONTEND_URL,
    'http://localhost:3000',
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// 🔥 Phase 4 Fix: XSS Sanitizer Apply করা হলো
app.use(xssClean);

if (process.env.NODE_ENV === 'development') app.use(morgan('dev'));

// Visitor tracking
app.use(async (req, res, next) => {
    if (req.method === 'GET') {
        try {
            const today = new Date().toISOString().split('T')[0];
            const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress;
            await Visitor.updateOne(
                { date: today },
                { $addToSet: { uniqueIps: ip } },
                { upsert: true }
            );
        } catch (err) {
            console.error('Visitor tracking error:', err.message);
        }
    }
    next();
});

// Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/user', userRoutes);
app.use('/api/v1/frames', frameRoutes);
app.use('/api/v1/fanwall', fanWallRoutes);
app.use('/api/v1/scores', scoreRoutes);
app.use('/api/v1/news', newsRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/tournaments', tournamentRoutes);
app.use('/api/v1/teams', teamRoutes);
app.use('/api/v1/matches', matchRoutes);

// Health check
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404
app.use((req, res, next) => {
    next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
});

// 🔥 Phase 11 Fix: Sentry v8/v9 Express Error Handler Placement
if (isSentryEnabled) {
    Sentry.setupExpressErrorHandler(app);
}

// Global error handler
app.use((err, req, res, next) => {
    console.error('❌ Error:', err.message);
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        success: false,
        message: err.message || 'Internal Server Error',
        errors: err.errors || [],
    });
});

module.exports = app;