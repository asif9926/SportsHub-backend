const axios = require('axios');
const asyncHandler = require('../../utils/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');

let cricketCache = { data: null, lastFetched: null };
let footballCache = { data: null, lastFetched: null };

// ৫ মিনিটের ক্যাশ (যাতে API লিমিট শেষ না হয়)
const CACHE_DURATION = 5 * 60 * 1000; 
const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY;

// ==========================================
// API Data Formatter
// ==========================================
const formatNewCricketData = (apiResponse) => {
    let formattedMatches = [];
    const matchesArray = apiResponse?.data || [];

    matchesArray.forEach(m => {
        let team1 = m.team_a || 'Team 1';
        let team2 = m.team_b || 'Team 2';
        let score1 = m.team_a_scores || '0';
        let score2 = m.team_b_scores || '0';
        let statusText = m.need_run_ball || m.toss || m.match_status || 'Match info unavailable';

        formattedMatches.push({
            matchType: m.series || m.match_type || 'Match',
            name: `${team1} vs ${team2}`,
            teams: [team1, team2],
            status: statusText,
            score: [ { r: score1 }, { r: score2 } ] 
        });
    });

    return formattedMatches;
};

// ১. Cricket Live Scores
exports.getCricketScores = asyncHandler(async (req, res) => {

    if (!RAPIDAPI_KEY) {
        return res.status(200).json(new ApiResponse(200, [], "API key not configured"));
    }

    const now = Date.now();
    if (cricketCache.data && (now - cricketCache.lastFetched < CACHE_DURATION)) {
        return res.status(200).json(new ApiResponse(200, cricketCache.data, "Fetched from cache"));
    }

    const options = {
        method: 'GET',
        url: 'https://cricket-live-line1.p.rapidapi.com/liveMatches',
        headers: {
            'x-rapidapi-key': RAPIDAPI_KEY,
            'x-rapidapi-host': 'cricket-live-line1.p.rapidapi.com',
            'Content-Type': 'application/json'
        },
        timeout: 10000
    };

    try {
        const response = await axios.request(options);
        cricketCache.data = formatNewCricketData(response.data); 
        cricketCache.lastFetched = now;

        res.status(200).json(new ApiResponse(200, cricketCache.data, "Fetched Live Data"));
    } catch (error) {
        console.error("New Cricket API Error:", error.message);
        res.status(200).json(new ApiResponse(200, cricketCache.data || [], "Failed to fetch from API"));
    }
});

// ২. Football Live Scores
exports.getFootballScores = asyncHandler(async (req, res) => {

    if (!RAPIDAPI_KEY) {
        return res.status(200).json(new ApiResponse(200, [], "API key not configured"));
    }

    const now = Date.now();
    if (footballCache.data && (now - footballCache.lastFetched < CACHE_DURATION)) {
        return res.status(200).json(new ApiResponse(200, footballCache.data, "Fetched from cache"));
    }

    const options = {
        method: 'GET',
        url: 'https://allsportsapi2.p.rapidapi.com/api/matches/live', 
        headers: {
            'x-rapidapi-key': RAPIDAPI_KEY,
            'x-rapidapi-host': 'allsportsapi2.p.rapidapi.com'
        },
        timeout: 10000
    };

    try {
        const response = await axios.request(options);
        footballCache.data = response.data.events || response.data.matches || response.data || [];
        footballCache.lastFetched = now;

        res.status(200).json(new ApiResponse(200, footballCache.data, "Fetched AllSports Live Data"));
    } catch (error) {
        console.error("Football API Error:", error.message);
        res.status(200).json(new ApiResponse(200, footballCache.data || [], "Failed to fetch from API"));
    }
});

// ৩. Get Recent/Completed Matches
exports.getRecentResults = asyncHandler(async (req, res) => {

    if (!RAPIDAPI_KEY) {
        return res.status(200).json(new ApiResponse(200, [], "API key not configured"));
    }
    
    const { sport } = req.params;
    let resultsData = [];

    try {
        if (sport === 'cricket') {
            const options = {
                method: 'GET',
                url: 'https://cricket-live-line1.p.rapidapi.com/recentMatches',
                headers: {
                    'x-rapidapi-key': RAPIDAPI_KEY,
                    'x-rapidapi-host': 'cricket-live-line1.p.rapidapi.com',
                    'Content-Type': 'application/json'
                },
                timeout: 10000
            };
            const response = await axios.request(options);
            resultsData = formatNewCricketData(response.data); 
            
        } else if (sport === 'football') {
            const options = {
                method: 'GET',
                url: 'https://allsportsapi2.p.rapidapi.com/api/events/schedule',
                params: { date: new Date().toISOString().split('T')[0] },
                headers: {
                    'x-rapidapi-key': RAPIDAPI_KEY,
                    'x-rapidapi-host': 'allsportsapi2.p.rapidapi.com'
                },
                timeout: 10000
            };
            const response = await axios.request(options);
            resultsData = response.data.events || response.data.matches || response.data || [];
        }

        res.status(200).json(new ApiResponse(200, resultsData, `${sport} recent results fetched successfully`));
    } catch (error) {
        console.error(`Results Error (${sport}):`, error.message); 
        res.status(200).json(new ApiResponse(200, [], "Failed to fetch recent results"));
    }
});