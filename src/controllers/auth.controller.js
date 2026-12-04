const bcrypt = require("bcryptjs");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const email = require("../services/email");
const { signToken, makeCode, hashCode } = require("../services/tokens");

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

async function issueCode(user) {
  const code = makeCode();
  user.verification = { codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS), attempts: 0 };
  await user.save();
  await email.sendVerificationCode(user.email, code);
}

exports.register = asyncHandler(async (req, res) => {
  const { email: addr, username, password, personality } = req.valid.body;
  const passwordHash = await bcrypt.hash(password, 10);

  const byEmail = await User.findOne({ email: addr });
  if (byEmail?.verified) throw new AppError(409, "Email already exists");
  const byName = await User.findOne({ username });
  if (byName && String(byName._id) !== String(byEmail?._id)) {
    if (byName.verified) throw new AppError(409, "Username already exists");
    await byName.deleteOne(); // stale unverified account holding the name
  }

  // An unverified account with the same email can be re-registered (lost code, typo...).
  const user = byEmail || new User({ email: addr });
  Object.assign(user, { username, passwordHash, personality, verified: false });
  await issueCode(user);
  res.status(201).json({ message: "Verification code sent", email: user.email });
});

exports.verify = asyncHandler(async (req, res) => {
  const { email: addr, code } = req.valid.body;
  const user = await User.findOne({ email: addr }).select("+verification");
  if (!user) throw new AppError(404, "User not found");
  if (user.verified) throw new AppError(400, "Already verified");
  const v = user.verification;
  if (!v?.codeHash || v.expiresAt < new Date()) throw new AppError(400, "Code expired, request a new one");
  if (v.attempts >= MAX_ATTEMPTS) throw new AppError(429, "Too many attempts, request a new code");
  if (v.codeHash !== hashCode(code)) {
    user.verification.attempts += 1;
    await user.save();
    throw new AppError(400, "Wrong code");
  }
  user.verified = true;
  user.verification = undefined;
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
});

exports.resendCode = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.valid.body.email });
  // Same answer whether or not the account exists, so emails can't be probed.
  if (user && !user.verified) await issueCode(user);
  res.json({ message: "If the account exists and is not verified, a new code was sent" });
});

exports.login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.valid.body;
  const user = await User.findOne(identifier.includes("@") ? { email: identifier.toLowerCase() } : { username: identifier }).select("+passwordHash");
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new AppError(401, "Wrong email/username or password");
  if (!user.verified) throw new AppError(403, "Email not verified");
  res.json({ token: signToken(user), user: user.toPublic() });
});
