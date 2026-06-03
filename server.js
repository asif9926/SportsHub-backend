require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { Server } = require('socket.io');
const socketHandler = require('./socket/socketHandler');
const jwt = require('jsonwebtoken');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();

        const server = app.listen(PORT, () => {
            console.log(`🚀 Server running on http://localhost:${PORT}`);
            console.log(`📌 Environment: ${process.env.NODE_ENV}`);
        });

        const io = new Server(server, {
            cors: {
                origin: [
                    process.env.FRONTEND_URL,
                    'http://localhost:3000',
                ].filter(Boolean),
                credentials: true,
                methods: ['GET', 'POST'],
            },
            pingTimeout: 60000,
            pingInterval: 25000,
        });

        io.use((socket, next) => {
            try {
                // ক্লায়েন্ট থেকে টোকেন নেওয়া
                const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
                
                if (!token) {
                    return next(new Error('Authentication error: No token provided'));
                }

                // টোকেন ভেরিফাই করা
                const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
                socket.user = decoded; // সকেটের সাথে ইউজারের তথ্য যুক্ত করে দেওয়া হলো
                next();
            } catch (err) {
                console.error('Socket Auth Error:', err.message);
                return next(new Error('Authentication error: Invalid or expired token'));
            }
        });

        app.set('io', io);
        socketHandler(io);

        const shutdown = (signal) => {
            console.log(`\n${signal} received. Shutting down...`);
            server.close(() => {
                console.log('✅ Server closed');
                process.exit(0);
            });
        };

        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('unhandledRejection', (err) => {
            console.error('❌ Unhandled Rejection:', err.message);
            server.close(() => process.exit(1));
        });

    } catch (error) {
        console.error('❌ Failed to start:', error.message);
        process.exit(1);
    }
};

startServer();