const AppError = require("../utils/AppError");
const User = require("../models/User");
const { verifyToken } = require("../services/tokens");

async function load(req) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) throw new AppError(401, "Missing token");
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.verified) throw new AppError(401, "User not found");
  req.user = user;
}

const requireAuth = (req, res, next) => load(req).then(() => next(), next);

// Runs after requireAuth, so req.user is already the verified account.
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") return next(new AppError(403, "Admin access only"));
  next();
};

module.exports = { requireAuth, requireAdmin };
