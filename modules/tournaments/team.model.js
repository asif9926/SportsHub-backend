const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    role: {
        type: String,
        enum: [
            'batsman', 'bowler', 'all-rounder', 'wicket-keeper',
            'forward', 'midfielder', 'defender', 'goalkeeper', 'coach'
        ],
        default: 'all-rounder',
    },
    jerseyNumber: { type: Number, default: null },
    battingStyle: {
        type: String,
        enum: ['right-hand', 'left-hand', 'N/A'],
        default: 'N/A',
    },
    bowlingStyle: {
        type: String,
        enum: ['right-arm-fast', 'right-arm-spin', 'left-arm-fast', 'left-arm-spin', 'N/A'],
        default: 'N/A',
    },

    profilePic: { type: String, default: '' },
    profilePicPublicId: { type: String, default: '' },
    isCaptain: { type: Boolean, default: false },
    isViceCaptain: { type: Boolean, default: false },
    
    // 🔥 NEW: Player Stats for Leaderboard
    stats: {
        runsScored: { type: Number, default: 0 },
        ballsFaced: { type: Number, default: 0 },
        wicketsTaken: { type: Number, default: 0 },
        runsConceded: { type: Number, default: 0 },
        ballsBowled: { type: Number, default: 0 },
        
        // 🔥 Phase 6: Football Stats
        goals: { type: Number, default: 0 },
        assists: { type: Number, default: 0 },
        yellowCards: { type: Number, default: 0 },
        redCards: { type: Number, default: 0 },
        isSuspended: { type: Boolean, default: false } // Red Card পেলে true হবে
    }
});

const teamSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, uppercase: true, maxlength: 5 },
    tournament: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tournament',
        required: true,
    },
    logo: { type: String, default: '' },
    logoPublicId: { type: String, default: '' },
players: [playerSchema],
    stats: {
        matchesPlayed: { type: Number, default: 0 },
        won: { type: Number, default: 0 },
        lost: { type: Number, default: 0 },
        draw: { type: Number, default: 0 },
        noResult: { type: Number, default: 0 },
        points: { type: Number, default: 0 },
        netRunRate: { type: Number, default: 0 },
        runsScored: { type: Number, default: 0 },
        // 🔥 Phase 3 Fix: overs থেকে balls-এ কনভার্ট
        ballsFaced: { type: Number, default: 0 }, 
        runsConceded: { type: Number, default: 0 },
        ballsBowled: { type: Number, default: 0 },
    },
}, { timestamps: true });

teamSchema.index({ tournament: 1 });

module.exports = mongoose.model('Team', teamSchema);