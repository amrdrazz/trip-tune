const { env } = require("../config/env");

let client;
function getClient() {
  if (!client) {
    const { Resend } = require("resend");
    client = new Resend(env.resendApiKey);
  }
  return client;
}

// Delivery never throws: the caller keeps the account and tells the user the mail did not go out.
async function send(to, subject, html, logLine) {
  if (!env.resendApiKey) {
    // No email provider configured (local dev / tests): print it instead.
    if (!env.isTest) console.log(`[email disabled] ${logLine}`);
    return { sent: false, reason: "no-provider" };
  }
  try {
    const { error } = await getClient().emails.send({ from: env.emailFrom, to, subject, html });
    if (error) throw new Error(error.message || JSON.stringify(error));
    return { sent: true };
  } catch (err) {
    console.error(`[email failed] ${to}: ${err.message}`);
    return { sent: false, reason: "send-failed" };
  }
}

async function sendVerificationCode(to, code) {
  return send(
    to,
    "Trip Tune verification code",
    `<p>Your Trip Tune verification code is:</p><h2>${code}</h2><p>It expires in 10 minutes.</p>`,
    `verification code for ${to}: ${code}`
  );
}

async function sendPasswordReset(to, url) {
  return send(
    to,
    "Trip Tune password reset",
    `<p>Use this link to set a new Trip Tune password. It works once and expires in an hour.</p><p><a href="${url}">${url}</a></p><p>If you did not ask for this, ignore the email.</p>`,
    `password reset link for ${to}: ${url}`
  );
}

module.exports = { sendVerificationCode, sendPasswordReset };
