// File: middlewares/xss.middleware.js
const sanitize = (obj) => {
    for (let key in obj) {
        if (typeof obj[key] === 'string') {
            obj[key] = obj[key].replace(/</g, "&lt;").replace(/>/g, "&gt;");
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
            sanitize(obj[key]); // 🔥 Fix: Recursive Call for nested objects
        }
    }
};

const xssClean = (req, res, next) => {
    if (req.body) sanitize(req.body);
    if (req.query) sanitize(req.query);
    if (req.params) sanitize(req.params);
    next();
};

module.exports = xssClean;