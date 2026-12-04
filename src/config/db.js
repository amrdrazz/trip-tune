const mongoose = require("mongoose");
const { env, assertEnv } = require("./env");

// Cached connection so serverless (Vercel) functions reuse it between requests.
let promise = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!promise) {
    assertEnv();
    promise = mongoose.connect(env.mongoUri, { bufferCommands: false }).catch((err) => {
      promise = null;
      throw err;
    });
  }
  await promise;
  return mongoose.connection;
}

module.exports = connectDB;
