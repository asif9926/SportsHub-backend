// File: modules/tournaments/ballEvent.model.js
const mongoose = require('mongoose');

const ballEventSchema = new mongoose.Schema({
    match: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true },
    tournament: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', required: true },
    innings: { type: Number, required: true }, // 1 or 2
    
    overNumber: { type: Number, required: true },
    ballNumber: { type: Number, required: true },
    runs: { type: Number, default: 0 },
    
    isWicket: { type: Boolean, default: false },
    wicketType: {
        type: String,
        enum: ['bowled', 'caught', 'lbw', 'run-out', 'stumped', 'hit-wicket', 'none'],
        default: 'none',
    },
    
    isExtra: { type: Boolean, default: false },
    extraType: {
        type: String,
        enum: ['wide', 'no_ball', 'leg_bye', 'bye', 'penalty', 'none'],
        default: 'none',
    },
    
    // 🔥 String এর বদলে ObjectId (Player)
    striker: { type: mongoose.Schema.Types.ObjectId, default: null },
    nonStriker: { type: mongoose.Schema.Types.ObjectId, default: null },
    bowler: { type: mongoose.Schema.Types.ObjectId, default: null },
    fielder: { type: mongoose.Schema.Types.ObjectId, default: null },
    
    // Commentary ছোট রাখতে maxlength ব্যবহার করা হলো (Free tier optimization)
    commentaryText: { type: String, default: '', maxlength: 200 }, 
    
    // Phase 1 Requirements: Idempotency & Undo tracking
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Scorer ID
    isUndone: { type: Boolean, default: false },
    undoneBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    idempotencyKey: { type: String, required: true, unique: true } // Double tap prevent করবে
}, { timestamps: true });

// 🚀 Indexes for performance
ballEventSchema.index({ match: 1, innings: 1, isUndone: 1 });
ballEventSchema.index({ tournament: 1 });
// ballEventSchema.index({ idempotencyKey: 1 }); 

// 🔥 Phase 14: TTL Index (Delete documents 90 days after creation to save 512MB storage)
ballEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7776000 }); // 90 * 24 * 60 * 60

module.exports = mongoose.model('BallEvent', ballEventSchema);