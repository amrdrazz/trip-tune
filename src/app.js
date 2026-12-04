const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const { env } = require("./config/env");
const connectDB = require("./config/db");
const routes = require("./routes");
const { globalLimiter } = require("./middleware/rateLimit");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();
app.set("trust proxy", 1);
app.use(helmet());

const origins = env.clientOrigin.split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: "100kb" }));
app.use(globalLimiter);

app.get("/", (req, res) => res.json({ name: "Trip Tune API", version: "1.0.0", docs: "see README.md", base: "/api" }));
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (e) {
    next(e);
  }
});
app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
