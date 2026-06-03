const Tournament = require('./tournament.model');
const Team = require('./team.model');
const Match = require('./match.model');
const asyncHandler = require('../../utils/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');
const { cloudinary } = require('../../middlewares/upload.middleware');
const NodeCache = require('node-cache');
const cache = new NodeCache({ stdTTL: 300 });

// POST /api/v1/tournaments
exports.createTournament = asyncHandler(async (req, res) => {
    const { name, sportType, format, location, startDate, endDate, description, prize } = req.body;

    if (!name || !sportType || !format) {
        throw new ApiError(400, 'name, sportType and format are required');
    }

    const bannerImage = req.file?.path || '';
    const bannerImagePublicId = req.file?.filename || '';

    const tournament = await Tournament.create({
        name,
        sportType,
        format,
        location,
        startDate,
        endDate,
        description,
        prize,
        bannerImage,
        bannerImagePublicId,
        organizer: req.user._id,
    });

    res.status(201).json(new ApiResponse(201, tournament, 'Tournament created successfully'));
});

// GET /api/v1/tournaments
exports.getAllTournaments = asyncHandler(async (req, res) => {
    const { sport, status } = req.query;
    const filter = {};
    if (sport) filter.sportType = sport;
    if (status) filter.status = status;

    const tournaments = await Tournament.find(filter)
        .populate('organizer', 'username profileImage')
        .sort({ createdAt: -1 });

    res.status(200).json(new ApiResponse(200, tournaments, 'Tournaments fetched'));
});

// GET /api/v1/tournaments/:id
exports.getTournamentById = asyncHandler(async (req, res) => {
    const tournament = await Tournament.findById(req.params.id)
        .populate('organizer', 'username profileImage')
        .populate('participatingTeams', 'name shortName logo stats');

    if (!tournament) throw new ApiError(404, 'Tournament not found');

    res.status(200).json(new ApiResponse(200, tournament, 'Tournament fetched'));
});

// PUT /api/v1/tournaments/:id
exports.updateTournament = asyncHandler(async (req, res) => {
    const tournament = await Tournament.findById(req.params.id);
    if (!tournament) throw new ApiError(404, 'Tournament not found');

    // 🔥 Phase 4 Fix: Ownership Check 
    // অ্যাডমিন অথবা যে টুর্নামেন্ট বানিয়েছে (organizer) শুধুমাত্র তারাই এডিট করতে পারবে
    if (tournament.organizer.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
        throw new ApiError(403, 'Security Error: You are not authorized to modify this tournament!');
    }

    const { name, status, location, startDate, endDate, description, prize, format } = req.body;
    if (name) tournament.name = name;
    if (status) tournament.status = status;
    if (location) tournament.location = location;
    if (startDate) tournament.startDate = startDate;
    if (endDate) tournament.endDate = endDate;
    if (description) tournament.description = description;
    if (prize) tournament.prize = prize;
    if (format) tournament.format = format;

    if (req.file) {
        if (tournament.bannerImagePublicId) {
            await cloudinary.uploader.destroy(tournament.bannerImagePublicId);
        }
        tournament.bannerImage = req.file.path;
        tournament.bannerImagePublicId = req.file.filename;
    }

    await tournament.save();
    res.status(200).json(new ApiResponse(200, tournament, 'Tournament updated'));
});



// DELETE /api/v1/tournaments/:id
exports.deleteTournament = asyncHandler(async (req, res) => {
    const tournament = await Tournament.findById(req.params.id);
    if (!tournament) throw new ApiError(404, 'Tournament not found');

    // 🔥 Phase 4 Fix: Ownership Check 
    if (tournament.organizer.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
        throw new ApiError(403, 'Security Error: You are not authorized to delete this tournament!');
    }

    if (tournament.bannerImagePublicId) {
        await cloudinary.uploader.destroy(tournament.bannerImagePublicId);
    }

    await Team.deleteMany({ tournament: tournament._id });
    await Match.deleteMany({ tournament: tournament._id });
    await Tournament.findByIdAndDelete(req.params.id);

    res.status(200).json(new ApiResponse(200, null, 'Tournament deleted successfully'));
});

// GET /api/v1/tournaments/:id/points-table
exports.getPointsTable = asyncHandler(async (req, res) => {
    const cacheKey = `points_table_${req.params.id}`;
    
    // 🔥 Phase 14: Check Cache first
    if (cache.has(cacheKey)) {
        return res.status(200).json(new ApiResponse(200, cache.get(cacheKey), 'Points table fetched from cache'));
    }

    const teams = await Team.find({ tournament: req.params.id })
        .select('name shortName logo stats')
        .sort({ 'stats.points': -1, 'stats.netRunRate': -1 });

    if (!teams.length) throw new ApiError(404, 'No teams found for this tournament');

    // Save to Cache
    cache.set(cacheKey, teams);

    res.status(200).json(new ApiResponse(200, teams, 'Points table fetched'));
});

// GET /api/v1/tournaments/:id/fixtures
exports.getFixtures = asyncHandler(async (req, res) => {
    const matches = await Match.find({ tournament: req.params.id })
        .populate('teamA', 'name shortName logo')
        .populate('teamB', 'name shortName logo')
        .sort({ scheduledDate: 1 });

    res.status(200).json(new ApiResponse(200, matches, 'Fixtures fetched'));
});

// @desc    Get Player Leaderboard (Top Batsmen & Bowlers)
exports.getPlayerLeaderboard = asyncHandler(async (req, res) => {
    const teams = await Team.find({ tournament: req.params.id });

    let allPlayers = [];
    teams.forEach(team => {
        team.players.forEach(player => {
            allPlayers.push({
                teamId: team._id,
                teamName: team.name,
                teamLogo: team.logo,
                playerId: player._id,
                name: player.name,
                role: player.role,
                profilePic: player.profilePic,
                stats: player.stats
            });
        });
    });

    // Top Batsmen (Orange Cap) - Sort by highest runs
    const topBatsmen = [...allPlayers]
        .filter(p => p.stats.runsScored > 0)
        .sort((a, b) => b.stats.runsScored - a.stats.runsScored)
        .slice(0, 10); 

    // Top Bowlers (Purple Cap) - Sort by highest wickets
    const topBowlers = [...allPlayers]
        .filter(p => p.stats.wicketsTaken > 0 || p.stats.ballsBowled > 0)
        .sort((a, b) => {
            if (b.stats.wicketsTaken !== a.stats.wicketsTaken) {
                return b.stats.wicketsTaken - a.stats.wicketsTaken;
            }
            // উইকেট সমান হলে যে কম রান দিয়েছে সে এগিয়ে থাকবে
            return a.stats.runsConceded - b.stats.runsConceded;
        })
        .slice(0, 10);

    res.status(200).json(new ApiResponse(200, { topBatsmen, topBowlers }, 'Leaderboard fetched successfully'));
});


// ─── Phase 8: GENERATE ROUND ROBIN FIXTURES ─────────────────────
exports.generateRoundRobinFixtures = asyncHandler(async (req, res) => {
    const tournamentId = req.params.id;
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new ApiError(404, 'Tournament not found');

    const teams = await Team.find({ tournament: tournamentId });
    if (teams.length < 2) throw new ApiError(400, 'Need at least 2 teams to generate fixtures');

    const matchesToCreate = [];
    let matchNumber = 1;

    // প্রত্যেক টিম সবার সাথে একবার করে খেলবে (Round Robin)
    for (let i = 0; i < teams.length; i++) {
        for (let j = i + 1; j < teams.length; j++) {
            matchesToCreate.push({
                tournament: tournamentId,
                sportType: tournament.sportType,
                teamA: teams[i]._id,
                teamB: teams[j]._id,
                matchLabel: `Match ${matchNumber}`,
                matchNumber: matchNumber,
                status: 'upcoming',
                'cricketData.totalOvers': tournament.format === 'T20' ? 20 : 10 // ডিফল্ট ওভার
            });
            matchNumber++;
        }
    }

    const matches = await Match.insertMany(matchesToCreate);
    res.status(201).json(new ApiResponse(201, matches, `${matches.length} Round Robin fixtures generated successfully!`));
});

// ─── Phase 8: GENERATE KNOCKOUT FIXTURES (Semi-Finals) ──────────
exports.generateKnockoutFixtures = asyncHandler(async (req, res) => {
    const tournamentId = req.params.id;
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new ApiError(404, 'Tournament not found');

    // পয়েন্ট টেবিল অনুযায়ী শীর্ষ ৪টি টিম বের করা
    const teams = await Team.find({ tournament: tournamentId })
        .sort({ 'stats.points': -1, 'stats.netRunRate': -1 })
        .limit(4);

    if (teams.length < 4) throw new ApiError(400, 'Need at least 4 teams in points table for Semi-Finals');

    // Semi-Final 1 (1st vs 4th)
    const sf1 = await Match.create({
        tournament: tournamentId,
        sportType: tournament.sportType,
        teamA: teams[0]._id, 
        teamB: teams[3]._id, 
        matchLabel: 'Semi-Final 1',
        status: 'upcoming'
    });

    // Semi-Final 2 (2nd vs 3rd)
    const sf2 = await Match.create({
        tournament: tournamentId,
        sportType: tournament.sportType,
        teamA: teams[1]._id, 
        teamB: teams[2]._id, 
        matchLabel: 'Semi-Final 2',
        status: 'upcoming'
    });

    res.status(201).json(new ApiResponse(201, [sf1, sf2], 'Semi-Final fixtures generated from Points Table!'));
});