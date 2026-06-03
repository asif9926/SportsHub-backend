require('dotenv').config();
const mongoose = require('mongoose');
const Team = require('../modules/tournaments/team.model');
const connectDB = require('../config/db');

const calculateNRR = (runsScored, ballsFaced, runsConceded, ballsBowled) => {
    if (!ballsFaced || !ballsBowled) return 0;
    const rpoScored = (runsScored / ballsFaced) * 6;
    const rpoConceded = (runsConceded / ballsBowled) * 6;
    return parseFloat((rpoScored - rpoConceded).toFixed(4));
};

const recalculateNRR = async () => {
    try {
        await connectDB();
        console.log('🚀 Starting NRR Recalculation for all existing teams...');

        const teams = await Team.find();
        let updatedCount = 0;

        for (const team of teams) {
            // নতুন ফর্মুলায় NRR ক্যালকুলেট করা হচ্ছে
            const newNRR = calculateNRR(
                team.stats.runsScored || 0,
                team.stats.ballsFaced || 0,
                team.stats.runsConceded || 0,
                team.stats.ballsBowled || 0
            );

            team.stats.netRunRate = newNRR;
            await team.save();
            updatedCount++;
        }

        console.log(`✅ NRR Recalculation complete! ${updatedCount} teams updated successfully.`);
        process.exit(0);
    } catch (error) {
        console.error('❌ Error recalculating NRR:', error.message);
        process.exit(1);
    }
};

recalculateNRR();