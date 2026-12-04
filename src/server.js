const app = require("./app");
const { env, assertEnv } = require("./config/env");
const connectDB = require("./config/db");

assertEnv();
connectDB()
  .then(() => app.listen(env.port, () => console.log(`Trip Tune API on http://localhost:${env.port}`)))
  .catch((e) => {
    console.error("Failed to start:", e.message);
    process.exit(1);
  });
