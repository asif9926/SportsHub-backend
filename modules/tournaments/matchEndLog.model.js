// File: modules/tournaments/matchEndLog.model.js
const mongoose = require('mongoose');

const matchEndLogSchema = new mongoose.Schema({
    match: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true },
    tournament: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', required: true },
    status: { 
        type: String, 
        enum: ['in-progress', 'completed', 'failed'], 
        default: 'in-progress' 
    },
    completedSteps: [{ type: String }], // e.g., 'step_1_match_saved', 'step_2_points_updated'
    errorLog: { type: String, default: '' },
    executedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('MatchEndLog', matchEndLogSchema);