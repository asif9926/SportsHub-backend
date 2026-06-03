// File: scripts/migratePhase1.js
require('dotenv').config();
const mongoose = require('mongoose');
const Match = require('../modules/tournaments/match.model');
const BallEvent = require('../modules/tournaments/ballEvent.model');
const connectDB = require('../config/db');

const up = async () => {
    await connectDB();
    console.log('🚀 Starting Phase 1 Migration...');
    
    // 🔥 Fix: Mongoose Schema বাইপাস করে সরাসরি MongoDB Collection থেকে ডাটা নেওয়া
    const db = mongoose.connection.db;
    const matches = await db.collection('matches').find({ sportType: 'cricket' }).toArray();
    
   // ✅ Fix — matches-এর উপর outer loop যোগ করো
let totalMoved = 0;
for (const match of matches) { 
    for (const [inningsNum, inningsKey] of [[1, 'innings1'], [2, 'innings2']]) {
        const balls = match.cricketData?.[inningsKey]?.balls || [];
        for (const ball of balls) {
            await BallEvent.create({
                ...ball,
                match: match._id,
                innings: inningsNum,
                idempotencyKey: `mig_${match._id}_${inningsNum}_${Date.now()}_${totalMoved}`,
                tournament: match.tournament,
            });
            totalMoved++;
        }
    }
}
    
    console.log(`✅ Migration complete. ${totalMoved} balls extracted.`);
    process.exit(0);
};

const down = async () => {
    // Rollback functionality (যদি কিছু ভুল হয়)
    await connectDB();
    console.log('⚠️ Rolling back Phase 1 Migration...');
    await BallEvent.deleteMany({});
    console.log('✅ Rollback complete. BallEvent collection cleared.');
    process.exit(0);
};

if (process.argv[2] === 'down') down();
else up();