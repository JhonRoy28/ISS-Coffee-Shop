const express = require("express");
const { getReorderRecommendations } = require("../controllers/reorderController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);
router.get("/", getReorderRecommendations);

module.exports = router;
