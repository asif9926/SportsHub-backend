const mongoose = require('mongoose');

const tournamentSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Tournament name is required'],
        trim: true,
    },
    sportType: {
        type: String,
        enum: ['cricket', 'football'],
        required: true,
    },
    format: {
        type: String,
        enum: ['T20', 'ODI', 'Test', 'The Hundred', '11-a-side', '7-a-side', '5-a-side'],
        required: true,
    },
    organizer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    status: {
        type: String,
        enum: ['upcoming', 'ongoing', 'completed'],
        default: 'upcoming',
    },
    description: { type: String, default: '' },
    startDate: { type: Date },
    endDate: { type: Date },
    location: { type: String, default: '' },
    prize: { type: String, default: '' },
    bannerImage: { type: String, default: '' },
    bannerImagePublicId: { type: String, default: '' },
    participatingTeams: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Team',
    }],
}, { timestamps: true });

module.exports = mongoose.model('Tournament', tournamentSchema);