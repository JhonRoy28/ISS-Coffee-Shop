const ActivityLog = require("../models/ActivityLog");

const ROLES = new Set(["admin", "staff"]);
const ACTIONS = new Set(["login", "logout", "failed_login"]);
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseDate = (value, label, endOfDay = false) => {
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || value.length > 64) {
    return { error: `${label} must be a valid date.` };
  }

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { error: `${label} must be a valid date.` };
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

const getActivityLogs = async (req, res, next) => {
  const role = req.query.role;
  const action = req.query.action;
  const username = req.query.username;
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const requestedLimit = req.query.limit === undefined
    ? DEFAULT_PAGE_SIZE
    : Number(req.query.limit);
  const limit = Math.min(requestedLimit, MAX_PAGE_SIZE);

  if (!Number.isInteger(page) || page < 1) {
    return res.status(400).json({ message: "Page must be a positive whole number." });
  }
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
    return res.status(400).json({ message: "Limit must be a positive whole number." });
  }
  if (role && !ROLES.has(role)) {
    return res.status(400).json({ message: "Role filter must be admin or staff." });
  }
  if (action && !ACTIONS.has(action)) {
    return res.status(400).json({ message: "Action filter is not supported." });
  }
  if (username !== undefined && (typeof username !== "string" || username.length > 100)) {
    return res.status(400).json({ message: "Username search must be 100 characters or fewer." });
  }

  const from = parseDate(req.query.from, "Start date");
  if (from?.error) return res.status(400).json({ message: from.error });
  const to = parseDate(req.query.to, "End date", true);
  if (to?.error) return res.status(400).json({ message: to.error });
  if (from && to && from > to) {
    return res.status(400).json({ message: "Start date must be on or before end date." });
  }

  const filter = {};
  if (role) filter.role = role;
  if (action) filter.action = action;
  if (username?.trim()) filter.username = { $regex: escapeRegex(username.trim()), $options: "i" };
  if (from || to) {
    filter.timestamp = {};
    if (from) filter.timestamp.$gte = from;
    if (to) filter.timestamp.$lte = to;
  }

  try {
    const [logs, total] = await Promise.all([
      ActivityLog.find(filter)
        .select("userId username role action timestamp ipAddress userAgent")
        .sort({ timestamp: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getActivityLogs,
};
