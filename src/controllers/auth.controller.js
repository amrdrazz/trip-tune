const bcrypt = require("bcryptjs");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const email = require("../services/email");
const { env } = require("../config/env");
const { signToken, makeCode, hashCode, makeResetToken, hashResetToken } = require("../services/tokens");

const CODE_TTL_MS = 10 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;

// A demo deployment without a verified sending domain can ask for the code back in the answer.
const showDebug = () => env.authDebugCodes || !env.isProd;
const resetUrlFor = (token) => `${env.appUrl.replace(/\/$/, "")}/reset-password?token=${token}`;

async function issueCode(user) {
  const code = makeCode();
  user.verification = { codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS), attempts: 0 };
  await user.save();
  // A mailer that returns nothing still counts as "not sent" rather than breaking the request.
  const mail = (await email.sendVerificationCode(user.email, code)) || { sent: false };
  return { code, mail };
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
  const { code, mail } = await issueCode(user);
  res.status(201).json({
    message: "Verification code sent",
    email: user.email,
    emailSent: mail.sent,
    ...(showDebug() ? { code } : {}),
  });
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
  let sent = false;
  let code;
  if (user && !user.verified) {
    const issued = await issueCode(user);
    sent = issued.mail.sent;
    code = issued.code;
  }
  res.json({
    message: "If the account exists and is not verified, a new code was sent",
    emailSent: sent,
    ...(showDebug() && code ? { code } : {}),
  });
});

exports.login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.valid.body;
  const user = await User.findOne(identifier.includes("@") ? { email: identifier.toLowerCase() } : { username: identifier }).select("+passwordHash");
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new AppError(401, "Wrong email/username or password");
  if (!user.verified) throw new AppError(403, "Email not verified");
  res.json({ token: signToken(user), user: user.toPublic() });
});

// Always answers the same way, so the endpoint cannot be used to find out who has an account.
exports.forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.valid.body.email });
  let sent = false;
  let resetUrl;
  if (user && user.verified) {
    const token = makeResetToken();
    user.reset = { tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) };
    await user.save();
    resetUrl = resetUrlFor(token);
    sent = ((await email.sendPasswordReset(user.email, resetUrl)) || { sent: false }).sent;
  }
  res.json({
    message: "If the account exists, a reset link was sent",
    emailSent: sent,
    ...(showDebug() && resetUrl ? { resetUrl } : {}),
  });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.valid.body;
  const user = await User.findOne({ "reset.tokenHash": hashResetToken(token) }).select("+reset");
  if (!user || !user.reset?.expiresAt || user.reset.expiresAt < new Date()) {
    throw new AppError(400, "Reset link is invalid or expired");
  }
  user.passwordHash = await bcrypt.hash(password, 10);
  // Following the link proves the mailbox, so the account no longer needs the code step.
  user.verified = true;
  user.reset = undefined;
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
});
