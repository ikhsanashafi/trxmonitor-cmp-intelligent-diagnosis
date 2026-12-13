const express = require('express');
const router = express.Router();
const activityLogService = require('../services/activity_log_service');
const { ensureAdmin } = require('../middleware/auth');

router.get('/', ensureAdmin, async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 50; // Menampilkan 50 log per halaman
    const offset = (page - 1) * limit;

    try {
        const totalLogs = await activityLogService.countLogs();
        const logs = await activityLogService.getLogs(limit, offset);
        const totalPages = Math.ceil(totalLogs / limit);

        res.render('activity_logs/index', {
            title: 'Activity Logs',
            logs,
            page,
            totalPages,
            csrfToken: req.csrfToken(),
            page_name: 'activity-logs' // Untuk highlight di sidebar
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal memuat log aktivitas.");
    }
});

module.exports = router;