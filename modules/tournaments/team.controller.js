const Team = require('./team.model');
const Tournament = require('./tournament.model');
const Match = require('./match.model');
const asyncHandler = require('../../utils/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');
const { cloudinary } = require('../../middlewares/upload.middleware');

// POST /api/v1/teams
exports.createTeam = asyncHandler(async (req, res) => {
    const { name, shortName, tournamentId } = req.body;
    if (!name || !shortName || !tournamentId) {
        throw new ApiError(400, 'name, shortName and tournamentId are required');
    }

    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new ApiError(404, 'Tournament not found');

    const logo = req.file?.path || '';
    const logoPublicId = req.file?.filename || '';

    const team = await Team.create({
        name,
        shortName: shortName.toUpperCase(),
        tournament: tournamentId,
        logo,
        logoPublicId,
    });

    tournament.participatingTeams.push(team._id);
    await tournament.save();

    res.status(201).json(new ApiResponse(201, team, 'Team created successfully'));
});

// POST /api/v1/teams/:teamId/players
exports.addPlayer = asyncHandler(async (req, res) => {
    const { name, role, isCaptain, isViceCaptain, jerseyNumber, battingStyle, bowlingStyle } = req.body;
    if (!name) throw new ApiError(400, 'Player name is required');

    const team = await Team.findById(req.params.teamId);
    if (!team) throw new ApiError(404, 'Team not found');

    const profilePic = req.file?.path || '';
    const profilePicPublicId = req.file?.filename || '';

    team.players.push({
        name,
        role: role || 'all-rounder',
        isCaptain: isCaptain === 'true' || isCaptain === true,
        isViceCaptain: isViceCaptain === 'true' || isViceCaptain === true,
        jerseyNumber: jerseyNumber ? Number(jerseyNumber) : null,
        battingStyle: battingStyle || 'N/A',
        bowlingStyle: bowlingStyle || 'N/A',
        profilePic,
        profilePicPublicId,
    });

    await team.save();
    res.status(201).json(new ApiResponse(201, team, 'Player added successfully'));
});

// DELETE /api/v1/teams/:teamId/players/:playerId
exports.removePlayer = asyncHandler(async (req, res) => {
    const team = await Team.findById(req.params.teamId);
    if (!team) throw new ApiError(404, 'Team not found');

    const player = team.players.id(req.params.playerId);
    if (!player) throw new ApiError(404, 'Player not found');

    if (player.profilePicPublicId) {
        await cloudinary.uploader.destroy(player.profilePicPublicId);
    }

    team.players.pull(req.params.playerId);
    await team.save();

    res.status(200).json(new ApiResponse(200, null, 'Player removed'));
});

// GET /api/v1/teams/tournament/:tournamentId
exports.getTeamsByTournament = asyncHandler(async (req, res) => {
    const teams = await Team.find({ tournament: req.params.tournamentId });
    res.status(200).json(new ApiResponse(200, teams, 'Teams fetched'));
});

// GET /api/v1/teams/:teamId
exports.getTeamById = asyncHandler(async (req, res) => {
    const team = await Team.findById(req.params.teamId).populate('tournament', 'name sportType format');
    if (!team) throw new ApiError(404, 'Team not found');
    res.status(200).json(new ApiResponse(200, team, 'Team fetched'));
});

// DELETE /api/v1/teams/:teamId
exports.deleteTeam = asyncHandler(async (req, res) => {
    const team = await Team.findById(req.params.teamId);
    if (!team) throw new ApiError(404, 'Team not found');

    if (team.logoPublicId) await cloudinary.uploader.destroy(team.logoPublicId);

    for (const player of team.players) {
        if (player.profilePicPublicId) {
            await cloudinary.uploader.destroy(player.profilePicPublicId);
        }
    }

    await Tournament.findByIdAndUpdate(team.tournament, {
        $pull: { participatingTeams: team._id },
    });

    await Team.findByIdAndDelete(team._id);
    res.status(200).json(new ApiResponse(200, null, 'Team deleted'));
});

// ─── Phase 10: GET TEAM MATCHES/FIXTURES (Public) ─────────────────────
exports.getTeamMatches = asyncHandler(async (req, res) => {
    const { teamId } = req.params;
    
    // যে ম্যাচগুলোতে teamA অথবা teamB হিসেবে এই টিমটি আছে
    const matches = await Match.find({
        $or: [{ teamA: teamId }, { teamB: teamId }]
    })
    .populate('teamA', 'name shortName logo')
    .populate('teamB', 'name shortName logo')
    .populate('tournament', 'name sportType format status')
    .sort({ scheduledDate: 1, createdAt: -1 });

    res.status(200).json(new ApiResponse(200, matches, 'Team matches fetched successfully'));
});

// ─── Phase 10: GET PLAYER PROFILE & STATS (Public) ─────────────────────
exports.getPlayerStats = asyncHandler(async (req, res) => {
    const { teamId, playerId } = req.params;
    
    const team = await Team.findById(teamId).populate('tournament', 'name sportType');
    if (!team) throw new ApiError(404, 'Team not found');

    const player = team.players.id(playerId);
    if (!player) throw new ApiError(404, 'Player not found');

    res.status(200).json(new ApiResponse(200, { 
        player, 
        teamInfo: { id: team._id, name: team.name, logo: team.logo }, 
        tournament: team.tournament 
    }, 'Player stats fetched successfully'));
});