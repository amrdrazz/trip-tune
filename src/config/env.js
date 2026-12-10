require("dotenv").config();

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  resendApiKey: process.env.RESEND_API_KEY,
  emailFrom: process.env.EMAIL_FROM || "Trip Tune <onboarding@resend.dev>",
  clientOrigin: process.env.CLIENT_ORIGIN || "", // comma separated, empty = allow all (dev only)
  cronSecret: process.env.CRON_SECRET || "",
  // Where the reset link points. Falls back to the first allowed client origin.
  appUrl: process.env.APP_URL || (process.env.CLIENT_ORIGIN || "").split(",")[0].trim() || "http://localhost:5173",
  // Hand the verification code / reset link back in the API answer. Off in production
  // unless the deployment asks for it, so a demo without a verified sending domain still works.
  authDebugCodes: process.env.AUTH_DEBUG_CODES === "true",
};

env.isTest = env.nodeEnv === "test";
env.isProd = env.nodeEnv === "production";

function assertEnv() {
  const missing = ["mongoUri", "jwtSecret"].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing env vars for: ${missing.join(", ")} (see .env.example)`);
}

module.exports = { env, assertEnv };
