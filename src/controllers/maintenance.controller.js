const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { env } = require("../config/env");

// Called by the Vercel cron job: deletes accounts that never verified their email.
exports.cleanupUsers = asyncHandler(async (req, res) => {
  const authorized = env.cronSecret
    ? req.headers.authorization === `Bearer ${env.cronSecret}`
    : req.headers["x-vercel-cron"] === "1";
  if (!authorized) throw new AppError(401, "Unauthorized");
  const r = await User.deleteMany({ verified: false, createdAt: { $lt: new Date(Date.now() - 60 * 60 * 1000) } });
  res.json({ deleted: r.deletedCount });
});
