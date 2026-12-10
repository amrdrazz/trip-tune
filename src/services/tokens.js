const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { env } = require("../config/env");

const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
const verifyToken = (token) => jwt.verify(token, env.jwtSecret);

const makeCode = () => String(crypto.randomInt(100000, 1000000));
const hashCode = (code) => crypto.createHmac("sha256", env.jwtSecret || "x").update(String(code)).digest("hex");

const makeResetToken = () => crypto.randomBytes(32).toString("hex");
const hashResetToken = (token) => crypto.createHmac("sha256", env.jwtSecret || "x").update(String(token)).digest("hex");

module.exports = { signToken, verifyToken, makeCode, hashCode, makeResetToken, hashResetToken };
