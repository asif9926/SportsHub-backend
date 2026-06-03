const mongoose = require('mongoose');

// ❌ ballEventSchema রিমুভ করা হয়েছে কারণ আমরা এটিকে আলাদা মডেলে নিয়ে গেছি

// 🔥 Phase 9: Fall of Wickets Schema
const fowSchema = new mongoose.Schema({
    score: { type: Number, required: true },
    wicketNumber: { type: Number, required: true },
    over: { type: Number, required: true },
    playerOut: { type: mongoose.Schema.Types.ObjectId, ref: 'Team.players' }
}, { _id: false });

const inningsSchema = new mongoose.Schema({
    battingTeam: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    overs: { type: Number, default: 0.0 },
    extras: {
        wide: { type: Number, default: 0 },
        noBall: { type: Number, default: 0 },
        legBye: { type: Number, default: 0 },
        bye: { type: Number, default: 0 },
        penalty: { type: Number, default: 0 },
        total: { type: Number, default: 0 },
    },
    // 🔥 Phase 9: FOW Array
    fallOfWickets: [fowSchema],
    isCompleted: { type: Boolean, default: false },
}, { _id: false });



const footballEventSchema = new mongoose.Schema({
    eventType: {
        type: String,
        enum: ['goal', 'yellow_card', 'red_card', 'substitution', 'penalty_goal', 'own_goal'],
        required: true,
    },
    minute: { type: Number, required: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    
    // 🔥 Phase 6: String থেকে ObjectId তে পরিবর্তন
    player: { type: mongoose.Schema.Types.ObjectId, default: null }, // Main player (scorer, carded player, playerIn)
    assistPlayer: { type: mongoose.Schema.Types.ObjectId, default: null },
    playerOut: { type: mongoose.Schema.Types.ObjectId, default: null }, // For substitution
    
    commentaryText: { type: String, default: '' },

    // 🔥 Phase 6: Undo & Idempotency Tracking
    isUndone: { type: Boolean, default: false },
    undoneBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    idempotencyKey: { type: String, required: true }
}, { _id: true, timestamps: true });


const matchSchema = new mongoose.Schema({
    tournament: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tournament',
        required: true,
    },
    sportType: {
        type: String,
        enum: ['cricket', 'football'],
        required: true,
    },
    matchNumber: { type: Number, default: 1 },
    matchLabel: { type: String, default: '' }, // e.g. "Quarter Final", "Final"
    teamA: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    teamB: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
    scheduledDate: { type: Date, default: null },
    venue: { type: String, default: '' },
    status: {
        type: String,
        enum: ['upcoming', 'toss', 'live', 'innings_break', 'completed', 'abandoned'],
        default: 'upcoming',
    },
    matchNote: { type: String, default: '' },
    toss: {
        wonBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
        decision: { type: String, enum: ['bat', 'bowl', 'kickoff', ''], default: '' },
    },

    scorers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],


    // Cricket
    cricketData: {
        totalOvers: { type: Number, default: 20 },
        currentInnings: { type: Number, default: 1 },
        innings1: { type: inningsSchema, default: () => ({}) },
        innings2: { type: inningsSchema, default: () => ({}) },

        // 🔥 Phase 8: Super Over Tracking
        superOver: {
            isSuperOver: { type: Boolean, default: false },
            innings1: { type: inningsSchema, default: () => ({}) },
            innings2: { type: inningsSchema, default: () => ({}) }
        },
        
        // 🔥 Phase 1 Fix: String থেকে ObjectId তে পরিবর্তন করা হলো
        currentStriker: { type: mongoose.Schema.Types.ObjectId, default: null },
        currentNonStriker: { type: mongoose.Schema.Types.ObjectId, default: null },
        currentBowler: { type: mongoose.Schema.Types.ObjectId, default: null },
        playingXI_A: [{ type: mongoose.Schema.Types.ObjectId }],
        playingXI_B: [{ type: mongoose.Schema.Types.ObjectId }],
    },
    // Football
    footballData: {
        scoreA: { type: Number, default: 0 },
        scoreB: { type: Number, default: 0 },
        currentMinute: { type: Number, default: 0 },
        isHalfTime: { type: Boolean, default: false },
        isExtraTime: { type: Boolean, default: false },
        penaltyScoreA: { type: Number, default: 0 },
        penaltyScoreB: { type: Number, default: 0 },
        events: [footballEventSchema],
    },

    result: {
        winner: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
        resultType: {
            type: String,
            enum: ['runs', 'wickets', 'goals', 'draw', 'super_over', 'penalty', 'abandoned', ''],
            default: '',
        },
        margin: { type: String, default: '' }, 
        description: { type: String, default: '' }, 
    },

    // 🔥 Phase 5 Fix: Crash Recovery & Reconnect Sync
    lastSyncedAt: { type: Date, default: Date.now },

// ... result অবজেক্ট ...
}, { timestamps: true, optimisticConcurrency: true }); // 🔥 Fix: versionKey: true যুক্ত করা হলো

// 🔥 Phase 1 Fix: ইনডেক্সিং
matchSchema.index({ tournament: 1, status: 1 });

// 🔥 Phase 3 Fix: Nested Virtuals রিমুভ করে Root Virtuals তৈরি করা হলো
matchSchema.virtual('crr').get(function() {
    if (this.sportType !== 'cricket' || this.status === 'upcoming') return 0;
    const inn = this.cricketData.currentInnings === 1 ? this.cricketData.innings1 : this.cricketData.innings2;
    if (!inn) return 0;
    const balls = Math.floor(inn.overs) * 6 + Math.round((inn.overs % 1) * 10);
    if (balls === 0) return 0;
    return parseFloat(((inn.runs / balls) * 6).toFixed(2));
});

matchSchema.virtual('rrr').get(function() {
    if (this.sportType !== 'cricket' || this.cricketData.currentInnings !== 2) return 0;
    const target = this.cricketData.innings1.runs + 1;
    const inn2 = this.cricketData.innings2;
    if (!inn2) return 0;
    const runsNeeded = target - inn2.runs;
    const ballsFaced = Math.floor(inn2.overs) * 6 + Math.round((inn2.overs % 1) * 10);
    const ballsLeft = (this.cricketData.totalOvers * 6) - ballsFaced;
    if (runsNeeded <= 0 || ballsLeft <= 0) return 0;
    return parseFloat(((runsNeeded / ballsLeft) * 6).toFixed(2));
});

matchSchema.set('toJSON', { virtuals: true });
matchSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Match', matchSchema); // 🔥 Fix: শুধুমাত্র একবার export
