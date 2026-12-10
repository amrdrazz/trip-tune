process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "local-secret";
process.env.CLIENT_ORIGIN = "http://localhost:4173";
process.env.RESEND_API_KEY = "x";
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
(async () => {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  await mongoose.connect(mongod.getUri(), { bufferCommands: false });
  await require("./src/seed/seed")();
  const app = require("./src/app");
  app.listen(5000, () => console.log("API up on 5000"));
})();
