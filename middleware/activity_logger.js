const activityLogService = require('../services/activity_log_service');

module.exports = (req, res, next) => {
    // Hanya catat jika user sudah login (session user ada)
    if (req.session && req.session.user) {
        const user = req.session.user;
        const ip = req.ip || req.connection.remoteAddress;
        const userAgent = req.get('User-Agent') || '';
        
        if (activityLogService && typeof activityLogService.log === 'function') {
            activityLogService.log(
                user.id, 
                user.username, 
                req.method, 
                req.originalUrl, 
                ip, 
                userAgent
            );
        }
    }
    next();
};