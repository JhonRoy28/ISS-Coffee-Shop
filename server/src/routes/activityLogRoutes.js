const express = require("express");
const { getActivityLogs } = require("../controllers/activityLogController");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

router.get("/", requireAuth, requireRole("admin"), getActivityLogs);

module.exports = router;
