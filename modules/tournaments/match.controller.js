const Match = require('./match.model');
const Team = require('./team.model');
const BallEvent = require('./ballEvent.model');
const MatchEndLog = require('./matchEndLog.model'); 
const asyncHandler = require('../../utils/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');
const liveMatchCache = new Map();

// ─── helpers ───────────────────────────────────────────────
const toOvers = (balls) => parseFloat(`${Math.floor(balls / 6)}.${balls % 6}`);

const countBalls = (overs) =>
    Math.floor(overs) * 6 + Math.round((overs % 1) * 10);

// 🔥 Phase 3 Fix: Correct NRR formula based on balls
const calculateNRR = (runsScored, ballsFaced, runsConceded, ballsBowled) => {
    if (!ballsFaced || !ballsBowled) return 0;
    // ফর্মুলা: (Total Runs / Total Overs) = (Total Runs / (Total Balls / 6)) = (Total Runs / Total Balls) * 6
    const rpoScored = (runsScored / ballsFaced) * 6;
    const rpoConceded = (runsConceded / ballsBowled) * 6;
    return parseFloat((rpoScored - rpoConceded).toFixed(4));
};



const emitToMatch = (req, matchId, event, data) => {
    const io = req.app.get('io');
    if (io) io.to(`match_${matchId}`).emit(event, data);
};

const emitToTournament = (req, tournamentId, event, data) => {
    const io = req.app.get('io');
    if (io) io.to(`tournament_${tournamentId}`).emit(event, data);
};

// ─── Phase 9: ASSIGN SCORERS TO MATCH ─────────────────────
exports.assignScorers = asyncHandler(async (req, res) => {
    const { scorerIds } = req.body; // Array of User IDs
    
    if (!Array.isArray(scorerIds)) {
        throw new ApiError(400, 'scorerIds must be an array of user IDs');
    }

    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');

    match.scorers = scorerIds;
    await match.save();

    res.status(200).json(new ApiResponse(200, match, 'Scorers assigned to match successfully!'));
});










// ─── CREATE MATCH ──────────────────────────────────────────
exports.createMatch = asyncHandler(async (req, res) => {
    const { tournamentId, sportType, teamAId, teamBId, scheduledDate, venue, matchLabel, matchNumber, totalOvers } = req.body;

    if (!tournamentId || !sportType || !teamAId || !teamBId) {
        throw new ApiError(400, 'tournamentId, sportType, teamAId, teamBId are required');
    }
    if (teamAId === teamBId) throw new ApiError(400, 'Teams must be different');

    const match = await Match.create({
        tournament: tournamentId,
        sportType,
        teamA: teamAId,
        teamB: teamBId,
        scheduledDate: scheduledDate || null,
        venue: venue || '',
        matchLabel: matchLabel || '',
        matchNumber: matchNumber || 1,
        'cricketData.totalOvers': totalOvers || 20,
        'cricketData.innings1.battingTeam': teamAId,
        'cricketData.innings2.battingTeam': teamBId,
    });

    const populated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo players')
        .populate('teamB', 'name shortName logo players')
        .populate('tournament', 'name sportType format');

    res.status(201).json(new ApiResponse(201, populated, 'Match created. Set toss next.'));
});

// ─── GET ALL MATCHES ───────────────────────────────────────
exports.getAllMatches = asyncHandler(async (req, res) => {
    const { tournamentId, status } = req.query;
    const filter = {};
    if (tournamentId) filter.tournament = tournamentId;
    if (status) filter.status = status;

    const matches = await Match.find(filter)
        .populate('teamA', 'name shortName logo')
        .populate('teamB', 'name shortName logo')
        .populate('tournament', 'name sportType format')
        .sort({ createdAt: -1 });

    res.status(200).json(new ApiResponse(200, matches, 'Matches fetched'));
});

// ─── GET MATCH BY ID ───────────────────────────────────────
exports.getMatchById = asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.id)
        .populate('teamA', 'name shortName logo players')
        .populate('teamB', 'name shortName logo players')
        .populate('tournament', 'name sportType format')
        .populate('toss.wonBy', 'name shortName')
        .populate('result.winner', 'name shortName logo');

    if (!match) throw new ApiError(404, 'Match not found');
    res.status(200).json(new ApiResponse(200, match, 'Match fetched'));
});

// ─── SET LINEUP ─────────────────────────────────────────────
exports.setLineup = asyncHandler(async (req, res) => {
    const { playingXI_A, playingXI_B } = req.body;
    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');

    if (playingXI_A) match.cricketData.playingXI_A = playingXI_A;
    if (playingXI_B) match.cricketData.playingXI_B = playingXI_B;
    await match.save();

    res.status(200).json(new ApiResponse(200, match, 'Lineup set'));
});

// ─── UPDATE TOSS ───────────────────────────────────────────
exports.updateToss = asyncHandler(async (req, res) => {
    const { wonById, decision } = req.body;
    if (!wonById || !decision) throw new ApiError(400, 'wonById and decision are required');

    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');
    if (match.status !== 'upcoming') throw new ApiError(400, 'Toss already done');

    match.toss = { wonBy: wonById, decision };
    match.status = 'toss';

    // Toss decision এ batting team ঠিক করো
    if (match.sportType === 'cricket') {
        const isTeamA = match.teamA.toString() === wonById;
        if (decision === 'bat') {
            match.cricketData.innings1.battingTeam = wonById;
            match.cricketData.innings2.battingTeam = isTeamA ? match.teamB : match.teamA;
        } else {
            match.cricketData.innings1.battingTeam = isTeamA ? match.teamB : match.teamA;
            match.cricketData.innings2.battingTeam = wonById;
        }
    }

    await match.save();

    const populated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo players')
        .populate('teamB', 'name shortName logo players')
        .populate('tournament', 'name sportType format')
        .populate('toss.wonBy', 'name shortName');

    emitToMatch(req, match._id, 'match_updated', populated);
    res.status(200).json(new ApiResponse(200, populated, 'Toss done! Match is LIVE'));
});

// ADD BALL (CRICKET) - Phase 2 100% Completed
exports.addBallEvent = asyncHandler(async (req, res) => {
    const {
        runs = 0, isWicket = false, wicketType = 'none',
        isExtra = false, extraType = 'none',
        striker, nonStriker, bowler, fielder, 
        idempotencyKey 
    } = req.body;

    if (!idempotencyKey) throw new ApiError(400, 'idempotencyKey is required to prevent double-tap');

    const existingBall = await BallEvent.findOne({ idempotencyKey });
    if (existingBall) return res.status(200).json(new ApiResponse(200, null, 'Ball already recorded (Idempotency matched)'));

    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');
    // addBallEvent ফাংশনে
if (match.status === 'toss') {
    match.status = 'live'; // প্রথম বলে অটোমেটিক লাইভ হবে
} else if (match.status !== 'live') {
    throw new ApiError(400, 'Match is not live');
}
    if (match.sportType !== 'cricket') throw new ApiError(400, 'This endpoint is for cricket only');

    // 🔥 Phase 9: Scorer Authorization Check
    if (req.user.role === 'scorer') {
        const isAssigned = match.scorers.some(s => s.toString() === req.user._id.toString());
        if (!isAssigned) {
            throw new ApiError(403, 'Security Error: You are not assigned to score this match!');
        }
    }




    const inningsKey = match.cricketData.currentInnings === 1 ? 'innings1' : 'innings2';
    const innings = match.cricketData[inningsKey];

    // 🔴 Phase 2 Fix: Innings switch-এর পরে আর ball add না হওয়ার validation 
    if (innings.isCompleted) {
        throw new ApiError(400, 'This innings is already completed. Cannot add more balls.');
    }

    // 🔴 Phase 2 Fix: Deep Cricket Math (Wide, No-ball, Penalty calculation)
    let totalRuns = Number(runs);
    let runsForBatsman = Number(runs);
    let runsForBowler = Number(runs);

    if (isExtra) {
        if (extraType === 'wide') {
            totalRuns = Number(runs) + 1; // 1 penalty + runs
            runsForBatsman = 0; // ব্যাটসম্যান রান পায় না
            runsForBowler = totalRuns; 
            innings.extras.wide += totalRuns;
            innings.extras.total += totalRuns;
        } else if (extraType === 'no_ball') {
            totalRuns = Number(runs) + 1; // 1 penalty + bat runs
            runsForBatsman = Number(runs); // ব্যাটসম্যান তার দৌড়ানো রান পায়
            runsForBowler = totalRuns;
            innings.extras.noBall += 1;
            innings.extras.total += totalRuns;
        } else if (extraType === 'penalty') {
            totalRuns = Number(runs); // সাধারণত 5 হয়
            runsForBatsman = 0;
            runsForBowler = 0; // বোলারের খাতায় যায় না
            innings.extras.penalty = (innings.extras.penalty || 0) + totalRuns;
            innings.extras.total += totalRuns;
        } else if (extraType === 'leg_bye' || extraType === 'bye') {
            runsForBatsman = 0;
            runsForBowler = 0; 
            if (extraType === 'leg_bye') innings.extras.legBye += totalRuns;
            if (extraType === 'bye') innings.extras.bye += totalRuns;
            innings.extras.total += totalRuns;
        }
    }

    innings.runs += totalRuns;
    if (isWicket) {
        innings.wickets += 1;
        
        // 🔥 Phase 9: Track Fall of Wickets
        let currentBallsForFow = countBalls(innings.overs);
        if (isBallCounted) currentBallsForFow += 1;

        innings.fallOfWickets.push({
            score: innings.runs + totalRuns,
            wicketNumber: innings.wickets,
            over: toOvers(currentBallsForFow),
            playerOut: striker || null
        });
    } 

    // Over calculate (ওয়াইড, নো-বল, পেনাল্টিতে বল কাউন্ট হয় না)
    const isBallCounted = !isExtra || (extraType !== 'wide' && extraType !== 'no_ball' && extraType !== 'penalty');
    let currentBalls = countBalls(innings.overs);
    
    const overNumber = Math.floor(currentBalls / 6);
    const ballNumber = (currentBalls % 6) + 1; 

    if (isBallCounted) {
        currentBalls += 1;
        innings.overs = toOvers(currentBalls);
    }

    const battingTeamId = innings.battingTeam;
    const bowlingTeamId = match.teamA.toString() === battingTeamId.toString() ? match.teamB : match.teamA;

    const battingTeam = await Team.findById(battingTeamId);
    const bowlingTeam = await Team.findById(bowlingTeamId);
    
    let commentary = `${totalRuns} run(s)`;

    if (battingTeam && bowlingTeam) {
        const strikerPlayer = striker ? battingTeam.players.id(striker) : null;
        if (strikerPlayer) {
            strikerPlayer.stats.runsScored += runsForBatsman;
            if (isBallCounted) strikerPlayer.stats.ballsFaced += 1;
        }

        const bowlerPlayer = bowler ? bowlingTeam.players.id(bowler) : null;
        if (bowlerPlayer) {
            if (isBallCounted) bowlerPlayer.stats.ballsBowled += 1;
            bowlerPlayer.stats.runsConceded += runsForBowler;
            
            // 🔴 Phase 2 Fix: No-ball + run-out combination (বোলার উইকেট পাবে না)
            if (isWicket && wicketType !== 'run-out' && wicketType !== 'none') {
                bowlerPlayer.stats.wicketsTaken += 1;
            }
        }

        await battingTeam.save();
        await bowlingTeam.save();
    }

    const newBallEvent = await BallEvent.create({
        match: match._id,
        tournament: match.tournament,
        innings: match.cricketData.currentInnings,
        overNumber,
        ballNumber,
        runs: totalRuns,
        isWicket,
        wicketType,
        isExtra,
        extraType,
        striker,
        nonStriker,
        bowler,
        fielder,
        commentaryText: commentary,
        idempotencyKey,
        createdBy: req.user._id
    });

    match.cricketData.currentStriker = striker;
    match.cricketData.currentNonStriker = nonStriker;
    match.cricketData.currentBowler = bowler;

    const totalOvers = match.cricketData.totalOvers;
    const allOut = innings.wickets >= 10;
    const oversComplete = Math.floor(innings.overs) >= totalOvers;

    if (allOut || oversComplete) {
        innings.isCompleted = true;
        if (match.cricketData.currentInnings === 1) {
            match.status = 'innings_break';
            match.matchNote = `Innings break! Target: ${innings.runs + 1} runs`;
        }
    }

    await match.save();

    const updated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo players')
        .populate('teamB', 'name shortName logo players')
        .populate('tournament', 'name sportType format');

    emitToMatch(req, match._id, 'ball_updated', { match: updated, lastBall: newBallEvent });
    // Update snapshot in memory
    liveMatchCache.set(match._id.toString(), updated);
    res.status(200).json(new ApiResponse(200, updated, 'Ball added successfully!'));
});


// ─── SWITCH INNINGS ────────────────────────────────────────
exports.switchInnings = asyncHandler(async (req, res) => {
    const { striker, nonStriker, bowler } = req.body;
    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');
    if (match.cricketData.currentInnings !== 1) throw new ApiError(400, 'Already in innings 2');
    if (!match.cricketData.innings1.isCompleted) throw new ApiError(400, 'Innings 1 is not complete yet');

    match.cricketData.currentInnings = 2;
    match.status = 'live';
    match.cricketData.currentStriker = striker || null;
match.cricketData.currentNonStriker = nonStriker || null;
match.cricketData.currentBowler = bowler || null;

    const target = match.cricketData.innings1.runs + 1;
    match.matchNote = `Target: ${target} runs`;
    await match.save();

    const updated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo players')
        .populate('teamB', 'name shortName logo players')
        .populate('tournament', 'name sportType format');

    emitToMatch(req, match._id, 'innings_switched', updated);
    res.status(200).json(new ApiResponse(200, updated, 'Innings 2 started!'));
});


// UNDO LAST BALL (CRICKET) - Phase 2 100% Completed
exports.undoLastBall = asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');

    const inningsKey = match.cricketData.currentInnings === 1 ? 'innings1' : 'innings2';
    const innings = match.cricketData[inningsKey];

    const lastBall = await BallEvent.findOne({
        match: match._id,
        innings: match.cricketData.currentInnings,
        isUndone: false
    }).sort({ createdAt: -1 });

    if (!lastBall) throw new ApiError(400, 'No balls left to undo');

    lastBall.isUndone = true;
    lastBall.undoneBy = req.user._id;
    await lastBall.save();

    let totalRuns = lastBall.runs;
    let runsForBatsman = Number(lastBall.runs);
    let runsForBowler = Number(lastBall.runs);

    if (lastBall.isExtra) {
        if (lastBall.extraType === 'wide') {
            runsForBatsman = 0;
            runsForBowler = totalRuns;
            innings.extras.wide -= totalRuns;
            innings.extras.total -= totalRuns;
        } else if (lastBall.extraType === 'no_ball') {
            // নো-বলের মোট রান থেকে ১ (পেনাল্টি) বাদ দিলে ব্যাটসম্যানের রান পাওয়া যাবে
            runsForBatsman = totalRuns - 1; 
            runsForBowler = totalRuns;
            innings.extras.noBall -= 1;
            innings.extras.total -= totalRuns;
        } else if (lastBall.extraType === 'penalty') {
            runsForBatsman = 0;
            runsForBowler = 0;
            innings.extras.penalty -= totalRuns;
            innings.extras.total -= totalRuns;
        } else if (lastBall.extraType === 'leg_bye' || lastBall.extraType === 'bye') {
            runsForBatsman = 0;
            runsForBowler = 0;
            if (lastBall.extraType === 'leg_bye') innings.extras.legBye -= totalRuns;
            if (lastBall.extraType === 'bye') innings.extras.bye -= totalRuns;
            innings.extras.total -= totalRuns;
        }
    }

    innings.runs -= totalRuns;
    if (lastBall.isWicket) {
        innings.wickets -= 1;
        // 🔥 Phase 9: Remove last FOW entry on Undo
        innings.fallOfWickets.pop();
    }

    const isBallCounted = !lastBall.isExtra || (lastBall.extraType !== 'wide' && lastBall.extraType !== 'no_ball' && lastBall.extraType !== 'penalty');
    if (isBallCounted) {
        const balls = countBalls(innings.overs) - 1;
        innings.overs = toOvers(Math.max(0, balls));
    }

    const battingTeamId = innings.battingTeam;
    const bowlingTeamId = match.teamA.toString() === battingTeamId.toString() ? match.teamB : match.teamA;

    const battingTeam = await Team.findById(battingTeamId);
    const bowlingTeam = await Team.findById(bowlingTeamId);

    if (battingTeam && bowlingTeam) {
        const strikerPlayer = lastBall.striker ? battingTeam.players.id(lastBall.striker) : null;
        if (strikerPlayer) {
            strikerPlayer.stats.runsScored -= runsForBatsman;
            if (isBallCounted) strikerPlayer.stats.ballsFaced -= 1;
        }

        const bowlerPlayer = lastBall.bowler ? bowlingTeam.players.id(lastBall.bowler) : null;
        if (bowlerPlayer) {
            if (isBallCounted) bowlerPlayer.stats.ballsBowled -= 1;
            bowlerPlayer.stats.runsConceded -= runsForBowler;
            
            if (lastBall.isWicket && lastBall.wicketType !== 'run-out' && lastBall.wicketType !== 'none') {
                bowlerPlayer.stats.wicketsTaken -= 1;
            }
        }

        await battingTeam.save();
        await bowlingTeam.save();
    }

    innings.isCompleted = false;
    if (match.status === 'innings_break') match.status = 'live';
    await match.save();

    const updated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo players')
        .populate('teamB', 'name shortName logo players')
        .populate('tournament', 'name sportType format');

    emitToMatch(req, match._id, 'ball_updated', { match: updated, lastBallUndone: true });
    // Update snapshot in memory
    liveMatchCache.set(match._id.toString(), updated);
    res.status(200).json(new ApiResponse(200, updated, 'Last ball undone successfully!'));
});


// END MATCH WITH CRASH SAFETY (Transaction Alternative)
exports.endMatch = asyncHandler(async (req, res) => {
    const { winnerId, resultType, margin, description } = req.body;
    const match = await Match.findById(req.params.id)
        .populate('teamA', 'name shortName')
        .populate('teamB', 'name shortName');

    
if (!match) throw new ApiError(404, 'Match not found'); // ← আগে

if (!['live', 'innings_break'].includes(match.status)) {
    throw new ApiError(400, 'Invalid transition: Match must be live to end');
}
    
    // 🔴 Phase 5 Fix: Start Logging
    const endLog = await MatchEndLog.create({
        match: match._id,
        tournament: match.tournament,
        status: 'in-progress',
        executedBy: req.user._id
    });

    try {
        // =============== STEP 1: Update Match Document ===============
        match.status = 'completed';
        match.result = {
            winner: winnerId || null,
            resultType: resultType || (match.sportType === 'cricket' ? 'runs' : 'goals'),
            margin: margin || '',
            description: description || '',
        };
        match.lastSyncedAt = Date.now();
        await match.save();
        
        endLog.completedSteps.push('step_1_match_saved');
        await endLog.save();




        // =============== STEP 2: Points Table Update ===============
        if (winnerId) {
            const loserId = match.teamA._id.toString() === winnerId
                ? match.teamB._id.toString()
                : match.teamA._id.toString();

            await Team.findByIdAndUpdate(winnerId, {
                $inc: { 'stats.matchesPlayed': 1, 'stats.won': 1, 'stats.points': 2 },
            });
            await Team.findByIdAndUpdate(loserId, {
                $inc: { 'stats.matchesPlayed': 1, 'stats.lost': 1 },
            });
        } else if (match.result.resultType === 'draw' || match.result.resultType === 'abandoned') {
            // 🔥 Phase 8: Draw বা Abandoned/No Result হলে উভয় দলকে +১ পয়েন্ট
            await Team.updateMany(
                { _id: { $in: [match.teamA._id, match.teamB._id] } },
                { 
                    $inc: { 
                        'stats.matchesPlayed': 1, 
                        'stats.points': 1,
                        'stats.draw': match.result.resultType === 'draw' ? 1 : 0,
                        'stats.noResult': match.result.resultType === 'abandoned' ? 1 : 0
                    } 
                }
            );
        }
        
        endLog.completedSteps.push('step_2_points_updated');
        await endLog.save();

        // =============== STEP 3: NRR Update (Cricket Only) ===============
        if (match.sportType === 'cricket') {
            const inn1 = match.cricketData.innings1;
            const inn2 = match.cricketData.innings2;
            const teamAId = match.teamA._id.toString();
            const teamBId = match.teamB._id.toString();

            const teamABatted1 = inn1.battingTeam?.toString() === teamAId;
            const totalBallsQuota = match.cricketData.totalOvers * 6;

            const runsA = teamABatted1 ? inn1.runs : inn2.runs;
            const runsB = teamABatted1 ? inn2.runs : inn1.runs;

            const ballsA = teamABatted1 
                ? (inn1.wickets === 10 ? totalBallsQuota : countBalls(inn1.overs))
                : (inn2.wickets === 10 ? totalBallsQuota : countBalls(inn2.overs));

            const ballsB = teamABatted1 
                ? (inn2.wickets === 10 ? totalBallsQuota : countBalls(inn2.overs))
                : (inn1.wickets === 10 ? totalBallsQuota : countBalls(inn1.overs));

            await Team.findByIdAndUpdate(teamAId, {
                $inc: { 'stats.runsScored': runsA, 'stats.ballsFaced': ballsA, 'stats.runsConceded': runsB, 'stats.ballsBowled': ballsB },
            });

            await Team.findByIdAndUpdate(teamBId, {
                $inc: { 'stats.runsScored': runsB, 'stats.ballsFaced': ballsB, 'stats.runsConceded': runsA, 'stats.ballsBowled': ballsA },
            });

            const teamAData = await Team.findById(teamAId);
            const teamBData = await Team.findById(teamBId);

            teamAData.stats.netRunRate = calculateNRR(teamAData.stats.runsScored, teamAData.stats.ballsFaced, teamAData.stats.runsConceded, teamAData.stats.ballsBowled);
            teamBData.stats.netRunRate = calculateNRR(teamBData.stats.runsScored, teamBData.stats.ballsFaced, teamBData.stats.runsConceded, teamBData.stats.ballsBowled);

            await teamAData.save();
            await teamBData.save();
            
            endLog.completedSteps.push('step_3_nrr_updated');
        }

        // =============== COMPLETION ===============
        endLog.status = 'completed';
        await endLog.save();

        const updated = await Match.findById(match._id)
            .populate('teamA', 'name shortName logo')
            .populate('teamB', 'name shortName logo')
            .populate('result.winner', 'name shortName logo')
            .populate('tournament', 'name sportType format');

        emitToMatch(req, match._id, 'match_ended', updated);
        
        // 🔥 Phase 7: Tournament রুমে ব্রডকাস্ট করা যেন পয়েন্ট টেবিল লাইভ আপডেট হয়
        emitToTournament(req, match.tournament, 'points_table_updated', { 
            message: 'Points table updated',
            matchId: match._id 
        });

        res.status(200).json(new ApiResponse(200, updated, 'Match completed & stats updated safely!'));

    } catch (error) {
        // 🔴 Phase 5 Fix: Catch Error and Log it
        endLog.status = 'failed';
        endLog.errorLog = error.message;
        await endLog.save();
        
        throw new ApiError(500, `Critical Error during Match End: ${error.message}. Process failed at step: ${endLog.completedSteps[endLog.completedSteps.length - 1]}`);
    }
});

// ─── ADD FOOTBALL EVENT (Phase 6 Upgraded) ────────────────────────────────────
exports.addFootballEvent = asyncHandler(async (req, res) => {
    const { eventType, minute, teamId, player, assistPlayer, playerOut, idempotencyKey } = req.body;

    if (!eventType || !minute || !teamId || !idempotencyKey) {
        throw new ApiError(400, 'eventType, minute, teamId and idempotencyKey are required');
    }

    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');
    if (match.sportType !== 'football') throw new ApiError(400, 'This endpoint is for football only');
    if (match.status !== 'live') throw new ApiError(400, 'Match is not live');

    // Idempotency Check (Double Tap Prevention)
    const eventExists = match.footballData.events.find(e => e.idempotencyKey === idempotencyKey);
    if (eventExists) return res.status(200).json(new ApiResponse(200, null, 'Event already recorded'));

    const isTeamA = match.teamA.toString() === teamId;
    let commentary = `${minute}' - ${eventType.replace('_', ' ')}`;

    // Score Update
    if (['goal', 'penalty_goal', 'own_goal'].includes(eventType)) {
        if (eventType === 'own_goal') {
            if (isTeamA) match.footballData.scoreB += 1;
            else match.footballData.scoreA += 1;
        } else {
            if (isTeamA) match.footballData.scoreA += 1;
            else match.footballData.scoreB += 1;
        }
    }

    // Player Stats Update
    const team = await Team.findById(teamId);
    if (team) {
        const mainPlayer = player ? team.players.id(player) : null;
        const assister = assistPlayer ? team.players.id(assistPlayer) : null;
        
        if (mainPlayer) {
            if (['goal', 'penalty_goal'].includes(eventType)) mainPlayer.stats.goals += 1;
            if (eventType === 'yellow_card') mainPlayer.stats.yellowCards += 1;
            if (eventType === 'red_card') {
                mainPlayer.stats.redCards += 1;
                mainPlayer.stats.isSuspended = true;
            }
            commentary = `${minute}' - ${mainPlayer.name} (${eventType.replace('_', ' ')})`;
        }
        
        if (assister && eventType === 'goal') {
            assister.stats.assists += 1;
            commentary += ` | Assist: ${assister.name}`;
        }
        await team.save();
    }

    match.footballData.currentMinute = minute;
    match.footballData.events.push({
        eventType,
        minute,
        team: teamId,
        player: player || null,
        assistPlayer: assistPlayer || null,
        playerOut: playerOut || null,
        commentaryText: commentary,
        idempotencyKey
    });

    await match.save();

    const updated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo')
        .populate('teamB', 'name shortName logo')
        .populate('tournament', 'name sportType format');

    emitToMatch(req, match._id, 'football_event', updated);
    res.status(200).json(new ApiResponse(200, updated, 'Football event added successfully'));
});

// ─── UPDATE MATCH STATUS (halftime etc) ───────────────────
exports.updateMatchStatus = asyncHandler(async (req, res) => {
    const { status, matchNote, isHalfTime, isExtraTime, currentMinute } = req.body; // isExtraTime যোগ হলো
    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');

    if (status) match.status = status;
    if (matchNote) match.matchNote = matchNote;
    if (match.sportType === 'football') {
        if (typeof isHalfTime === 'boolean') match.footballData.isHalfTime = isHalfTime;
        if (typeof isExtraTime === 'boolean') match.footballData.isExtraTime = isExtraTime; // যোগ হলো
        if (currentMinute) match.footballData.currentMinute = currentMinute;
    }

    await match.save();

    const updated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo')
        .populate('teamB', 'name shortName logo')
        .populate('tournament', 'name sportType format');

    emitToMatch(req, match._id, 'match_updated', updated);
    res.status(200).json(new ApiResponse(200, updated, 'Match status updated'));
});

// ─── UNDO LAST FOOTBALL EVENT (Phase 6) ────────────────────────────────────
exports.undoLastFootballEvent = asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');
    if (match.sportType !== 'football') throw new ApiError(400, 'This endpoint is for football only');

    // Get the last valid event
    const validEvents = match.footballData.events.filter(e => !e.isUndone);
    if (validEvents.length === 0) throw new ApiError(400, 'No events left to undo');
    
    const lastEvent = validEvents[validEvents.length - 1];
    lastEvent.isUndone = true;
    lastEvent.undoneBy = req.user._id;

    const isTeamA = match.teamA.toString() === lastEvent.team.toString();

    // Reverse Score
    if (['goal', 'penalty_goal', 'own_goal'].includes(lastEvent.eventType)) {
        if (lastEvent.eventType === 'own_goal') {
            if (isTeamA) match.footballData.scoreB = Math.max(0, match.footballData.scoreB - 1);
            else match.footballData.scoreA = Math.max(0, match.footballData.scoreA - 1);
        } else {
            if (isTeamA) match.footballData.scoreA = Math.max(0, match.footballData.scoreA - 1);
            else match.footballData.scoreB = Math.max(0, match.footballData.scoreB - 1);
        }
    }

    // Reverse Player Stats
    const team = await Team.findById(lastEvent.team);
    if (team) {
        const mainPlayer = lastEvent.player ? team.players.id(lastEvent.player) : null;
        const assister = lastEvent.assistPlayer ? team.players.id(lastEvent.assistPlayer) : null;

        if (mainPlayer) {
            if (['goal', 'penalty_goal'].includes(lastEvent.eventType)) mainPlayer.stats.goals = Math.max(0, mainPlayer.stats.goals - 1);
            if (lastEvent.eventType === 'yellow_card') mainPlayer.stats.yellowCards = Math.max(0, mainPlayer.stats.yellowCards - 1);
            if (lastEvent.eventType === 'red_card') {
                mainPlayer.stats.redCards = Math.max(0, mainPlayer.stats.redCards - 1);
                if (mainPlayer.stats.redCards === 0) mainPlayer.stats.isSuspended = false;
            }
        }
        
        if (assister && lastEvent.eventType === 'goal') {
            assister.stats.assists = Math.max(0, assister.stats.assists - 1);
        }
        await team.save();
    }

    await match.save();

    const updated = await Match.findById(match._id)
        .populate('teamA', 'name shortName logo')
        .populate('teamB', 'name shortName logo')
        .populate('tournament', 'name sportType format');

    emitToMatch(req, match._id, 'football_event', updated); // Using same socket event
    res.status(200).json(new ApiResponse(200, updated, 'Last football event undone successfully'));
});




// ─── GET MATCHES BY TOURNAMENT (Frontend Connection) ───────────────────────
exports.getMatchesByTournament = asyncHandler(async (req, res) => {
    // আপনার ডাটাবেস স্কিমা অনুযায়ী tournament ফিল্ড দিয়ে সার্চ করা হচ্ছে
    const matches = await Match.find({ tournament: req.params.tournamentId })
        .populate('teamA', 'name shortName logo')
        .populate('teamB', 'name shortName logo')
        .populate('tournament', 'name sportType format')
        .sort({ scheduledDate: 1, createdAt: -1 });

    res.status(200).json(new ApiResponse(200, matches, "Matches fetched successfully"));
});


// UPDATE GENERAL MATCH INFO (Field Whitelist Added)
exports.updateMatch = asyncHandler(async (req, res) => {
    // 🔴 Phase 2 Fix: Field Whitelist [Bug C-03]
    // শুধুমাত্র এই ফিল্ডগুলোই আপডেট করা যাবে
    const allowedFields = ['venue', 'scheduledDate', 'matchLabel', 'matchNote', 'status'];
    const updateData = {};
    
    Object.keys(req.body).forEach(key => {
        if (allowedFields.includes(key)) {
            updateData[key] = req.body[key];
        }
    });

    const match = await Match.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true });
    if (!match) throw new ApiError(404, 'Match not found');

    res.status(200).json(new ApiResponse(200, match, "Match updated successfully"));
});


// ─── DELETE MATCH ───────────────────────────────────────
exports.deleteMatch = asyncHandler(async (req, res) => {
    const match = await Match.findByIdAndDelete(req.params.id);
    if (!match) throw new ApiError(404, 'Match not found');
    res.status(200).json(new ApiResponse(200, null, "Match deleted successfully"));
});

// REPAIR FAILED MATCH END (Phase 5 Completion)
exports.repairMatch = asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    
    // ফেইল হওয়া লগটি খুঁজুন
    const failedLog = await MatchEndLog.findOne({ match: matchId, status: 'failed' });
    if (!failedLog) {
        throw new ApiError(404, 'No failed process found for this match. Match is safe.');
    }

    const match = await Match.findById(matchId);
    if (!match) throw new ApiError(404, 'Match not found');

    // যে স্টেপগুলো কমপ্লিট হয়নি, শুধু সেগুলো এক্সিকিউট করবো
    const completed = failedLog.completedSteps;

    try {
        // Step 1: যদি পয়েন্ট আপডেট না হয়ে থাকে
        if (!completed.includes('step_2_points_updated')) {
            const winnerId = match.result.winner;
            if (winnerId) {
                const loserId = match.teamA.toString() === winnerId.toString() ? match.teamB : match.teamA;
                await Team.findByIdAndUpdate(winnerId, { $inc: { 'stats.matchesPlayed': 1, 'stats.won': 1, 'stats.points': 2 } });
                await Team.findByIdAndUpdate(loserId, { $inc: { 'stats.matchesPlayed': 1, 'stats.lost': 1 } });
            } else if (match.result.resultType === 'draw') {
                await Team.updateMany(
                    { _id: { $in: [match.teamA, match.teamB] } },
                    { $inc: { 'stats.matchesPlayed': 1, 'stats.draw': 1, 'stats.points': 1 } }
                );
            }
            failedLog.completedSteps.push('step_2_points_updated');
            await failedLog.save();
        }

        // repairMatch ফাংশনে
if (!completed.includes('step_3_nrr_updated') && match.sportType === 'cricket') {
    // 🔥 Fix: আসল NRR recalculate logic বসানো হলো
    const teamAData = await Team.findById(match.teamA);
    const teamBData = await Team.findById(match.teamB);

    teamAData.stats.netRunRate = calculateNRR(
        teamAData.stats.runsScored, teamAData.stats.ballsFaced, 
        teamAData.stats.runsConceded, teamAData.stats.ballsBowled
    );
    teamBData.stats.netRunRate = calculateNRR(
        teamBData.stats.runsScored, teamBData.stats.ballsFaced, 
        teamBData.stats.runsConceded, teamBData.stats.ballsBowled
    );

    await teamAData.save();
    await teamBData.save();

    failedLog.completedSteps.push('step_3_nrr_updated');
    await failedLog.save();
}
        // সবকিছু সফল হলে লগ স্ট্যাটাস completed করে দিন
        failedLog.status = 'completed';
        failedLog.errorLog = 'Repaired successfully by admin';
        await failedLog.save();

        res.status(200).json(new ApiResponse(200, match, 'Match repaired successfully! All stats synced.'));

    } catch (error) {
        throw new ApiError(500, `Repair failed again: ${error.message}`);
    }
});

// ─── Phase 10: GET BALL-BY-BALL FEED (Public) ─────────────────────
exports.getMatchBalls = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { limit = 50, page = 1 } = req.query; // Pagination for performance
    const skip = (page - 1) * limit;

    const balls = await BallEvent.find({ match: id, isUndone: false })
        .sort({ createdAt: -1 }) // সবচেয়ে নতুন বলগুলো আগে আসবে
        .skip(skip)
        .limit(parseInt(limit))
        .populate('striker', 'name')
        .populate('nonStriker', 'name')
        .populate('bowler', 'name')
        .populate('fielder', 'name');

    res.status(200).json(new ApiResponse(200, balls, 'Ball-by-ball feed fetched successfully'));
});

// ─── Phase 12: GET ADVANCED MATCH STATS (Analytics) ─────────────────────
exports.getAdvancedMatchStats = asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    const match = await Match.findById(matchId);
    
    if (!match) throw new ApiError(404, 'Match not found');
    if (match.sportType !== 'cricket') {
        throw new ApiError(400, 'Advanced stats are currently available for cricket only');
    }

    // ১. এই ম্যাচের সব ভ্যালিড বল ফেচ করা
    const balls = await BallEvent.find({ match: matchId, isUndone: false }).sort({ createdAt: 1 });

    // ২. Manhattan Graph (প্রতি ওভারের রান) & Over Phases (Powerplay, Middle, Death)
    const manhattan = { innings1: {}, innings2: {} };
    const phases = {
        innings1: { powerplay: 0, middle: 0, death: 0 },
        innings2: { powerplay: 0, middle: 0, death: 0 }
    };

    balls.forEach(ball => {
        const innKey = ball.innings === 1 ? 'innings1' : 'innings2';
        
        // Manhattan Calculation
        if (!manhattan[innKey][ball.overNumber]) {
            manhattan[innKey][ball.overNumber] = 0;
        }
        manhattan[innKey][ball.overNumber] += ball.runs;

        // Phase Calculation (Powerplay: Over 0-5, Middle: Over 6-14, Death: Over 15-19)
        if (ball.overNumber <= 5) phases[innKey].powerplay += ball.runs;
        else if (ball.overNumber <= 14) phases[innKey].middle += ball.runs;
        else phases[innKey].death += ball.runs;
    });

    // ফ্রন্টএন্ড চার্টের জন্য ডেটা ফরম্যাট করা
    const formatManhattan = (data) => Object.keys(data).map(over => ({ over: parseInt(over) + 1, runs: data[over] }));

    // ৩. Partnership Calculation (Fall of Wickets ব্যবহার করে)
    const calculatePartnerships = (innings) => {
        let partnerships = [];
        let previousScore = 0;
        
        if (innings.fallOfWickets && innings.fallOfWickets.length > 0) {
            innings.fallOfWickets.forEach(fow => {
                partnerships.push({
                    wicket: fow.wicketNumber,
                    runs: fow.score - previousScore,
                    over: fow.over
                });
                previousScore = fow.score;
            });
        }
        // রানিং বা অপরাজিত পার্টনারশিপ
        if (!innings.isCompleted || innings.wickets < 10) {
            partnerships.push({
                wicket: innings.wickets + 1,
                runs: innings.runs - previousScore,
                status: 'unbeaten'
            });
        }
        return partnerships;
    };

    const advancedStats = {
        manhattan: {
            innings1: formatManhattan(manhattan.innings1),
            innings2: formatManhattan(manhattan.innings2)
        },
        phases,
        partnerships: {
            innings1: calculatePartnerships(match.cricketData.innings1),
            innings2: calculatePartnerships(match.cricketData.innings2)
        }
    };

    res.status(200).json(new ApiResponse(200, advancedStats, 'Advanced match stats fetched successfully'));
});