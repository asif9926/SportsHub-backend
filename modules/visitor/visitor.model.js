const mongoose = require('mongoose');

const visitorSchema = new mongoose.Schema({
    date: { type: String, required: true, unique: true },
    uniqueIps: [{ type: String }],
}, { timestamps: false });

module.exports = mongoose.model('Visitor', visitorSchema);