const rateLimit = require("express-rate-limit");
const { env } = require("../config/env");

const make = (windowMs, limit) =>
  rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, skip: () => env.isTest, message: { message: "Too many requests, try again later" } });

module.exports = {
  globalLimiter: make(60 * 1000, 120),
  authLimiter: make(15 * 60 * 1000, 30),
};
