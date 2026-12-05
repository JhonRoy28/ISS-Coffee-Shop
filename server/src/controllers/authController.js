const argon2 = require("argon2");
const ActivityLog = require("../models/ActivityLog");
const User = require("../models/User");
const { hashSetupToken, toPublicUser } = require("../utils/userSecurity");
const isValidPassword = require("../utils/passwordPolicy");

const SESSION_COOKIE_NAME = "brewstock.sid";
const PASSWORD_HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
};

const saveSession = (session) => new Promise((resolve, reject) => {
  session.save((error) => error ? reject(error) : resolve());
});

const destroySession = (session) => new Promise((resolve, reject) => {
  session.destroy((error) => error ? reject(error) : resolve());
});

const regenerateSession = (session) => new Promise((resolve, reject) => {
  session.regenerate((error) => error ? reject(error) : resolve());
});

const recordAuthActivity = (req, { user, username, action }) => {
  const userAgent = req.get("user-agent");
  return ActivityLog.create({
    userId: user?._id || null,
    username: (user?.name || username).slice(0, 254),
    role: user?.role || null,
    action,
    ipAddress: typeof req.ip === "string" ? req.ip.slice(0, 128) : undefined,
    userAgent: typeof userAgent === "string" ? userAgent.slice(0, 512) : undefined,
  });
};

const login = async (req, res, next) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!email || email.length > 254 || typeof password !== "string" || !password || password.length > 128) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  try {
    const user = await User.findOne({ email })
      .select("+passwordHash +sessionVersion");
    if (
      !user
      || !user.isActive
      || !user.passwordHash
      || !(await argon2.verify(user.passwordHash, password))
    ) {
      await recordAuthActivity(req, {
        user,
        username: email,
        action: "failed_login",
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }

    await regenerateSession(req.session);
    req.session.userId = String(user._id);
    req.session.sessionVersion = user.sessionVersion;
    await saveSession(req.session);
    try {
      await recordAuthActivity(req, {
        user,
        username: user.name,
        action: "login",
      });
    } catch (activityError) {
      try {
        await destroySession(req.session);
      } catch (sessionError) {
        return next(sessionError);
      }
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
      return next(activityError);
    }

    return res.status(200).json({ user: toPublicUser(user) });
  } catch (error) {
    return next(error);
  }
};

const completePasswordSetup = async (req, res, next) => {
  const { token, password } = req.body || {};
  if (typeof token !== "string" || token.length > 128 || !isValidPassword(password)) {
    return res.status(400).json({
      message: "Use a valid setup link and a 12 to 128 character password with uppercase, lowercase, and a special character.",
    });
  }

  try {
    const user = await User.findOne({
      passwordSetupTokenHash: hashSetupToken(token),
      passwordSetupExpiresAt: { $gt: new Date() },
      isActive: true,
    }).select("+passwordHash +passwordSetupTokenHash +passwordSetupExpiresAt +sessionVersion");

    if (!user || user.passwordHash) {
      return res.status(400).json({ message: "This password setup link is invalid or expired." });
    }

    user.passwordHash = await argon2.hash(password, PASSWORD_HASH_OPTIONS);
    user.passwordSetAt = new Date();
    user.passwordSetupTokenHash = undefined;
    user.passwordSetupExpiresAt = undefined;
    user.sessionVersion += 1;
    await user.save();

    return res.status(200).json({ message: "Password set. You can now sign in." });
  } catch (error) {
    return next(error);
  }
};

const logout = async (req, res, next) => {
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };

  let activityError = null;
  if (req.session?.userId) {
    try {
      const user = await User.findById(req.session.userId).select("name role").lean();
      if (user) {
        await recordAuthActivity(req, {
          user,
          username: user.name,
          action: "logout",
        });
      }
    } catch (error) {
      activityError = error;
    }
  }

  if (req.session) {
    try {
      await destroySession(req.session);
    } catch (error) {
      return next(error);
    }
  }
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
  if (activityError) return next(activityError);
  return res.status(200).json({ message: "Signed out." });
};

const getCurrentUser = (req, res) => {
  res.status(200).json({ user: toPublicUser(req.user) });
};

module.exports = {
  completePasswordSetup,
  getCurrentUser,
  login,
  logout,
};
