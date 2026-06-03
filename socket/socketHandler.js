const Match = require('../modules/tournaments/match.model'); 
const BallEvent = require('../modules/tournaments/ballEvent.model'); 

const socketHandler = (io) => {
    io.on('connection', (socket) => {
        console.log(`🟢 Connected: ${socket.id}`);

        // Generic room (fanwall, etc)
        socket.on('join_room', (room) => {
            socket.join(room);
            console.log(`Socket ${socket.id} joined room: ${room}`);
        });

        // 🔥 Phase 7: Tournament Room (পয়েন্টস টেবিল আপডেটের জন্য)
        socket.on('join_tournament', (tournamentId) => {
            socket.join(`tournament_${tournamentId}`);
            console.log(`Socket ${socket.id} joined tournament room: tournament_${tournamentId}`);
        });

        // 🔥 Phase 7: Validate Match & Reconnect Sync
        socket.on('join_match', async (matchId) => {
            try {
                // ১. DB তে চেক করা ম্যাচ ভ্যালিড কিনা
                const match = await Match.findById(matchId).select('_id status');
                if (!match) {
                    socket.emit('error', { message: 'Invalid Match ID' });
                    return;
                }

                socket.join(`match_${matchId}`);
                console.log(`Socket ${socket.id} joined match room: match_${matchId}`);

                // ২. Client reconnect হলে শেষের ৬টি বল (1 over) re-emit করা
                const lastBalls = await BallEvent.find({ match: matchId, isUndone: false })
                    .sort({ createdAt: -1 })
                    .limit(6);
                
                // ক্লায়েন্টকে মিস হওয়া ইভেন্টগুলো পাঠানো (সঠিক অর্ডারে রাখার জন্য reverse)
                socket.emit('sync_missed_events', lastBalls.reverse());

            } catch (error) {
                console.error("Socket Join Match Error:", error);
                socket.emit('error', { message: 'Server error while joining match' });
            }
        });

        socket.on('leave_match', (matchId) => {
            socket.leave(`match_${matchId}`);
            console.log(`Socket ${socket.id} left match room: match_${matchId}`);
        });

        // FanWall message
        socket.on('send_message', (data) => {
            if (data?.room) {
                io.to(data.room).emit('receive_message', data);
            }
        });

        // 🔥 Phase 7: Ping/Pong Heartbeat (Dead connection detect করতে)
        socket.on('ping', () => {
            socket.emit('pong', { timestamp: Date.now() });
        });

        socket.on('disconnect', () => {
            console.log(`🔴 Disconnected: ${socket.id}`);
        });
    });
};

module.exports = socketHandler;