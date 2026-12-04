const { env } = require("../config/env");

let client;
function getClient() {
  if (!client) {
    const { Resend } = require("resend");
    client = new Resend(env.resendApiKey);
  }
  return client;
}

async function sendVerificationCode(to, code) {
  if (!env.resendApiKey) {
    // No email provider configured (local dev / tests): print the code instead.
    if (!env.isTest) console.log(`[email disabled] verification code for ${to}: ${code}`);
    return;
  }
  const { error } = await getClient().emails.send({
    from: env.emailFrom,
    to,
    subject: "Trip Tune verification code",
    html: `<p>Your Trip Tune verification code is:</p><h2>${code}</h2><p>It expires in 10 minutes.</p>`,
  });
  if (error) throw new Error(`Email failed: ${error.message || JSON.stringify(error)}`);
}

module.exports = { sendVerificationCode };
