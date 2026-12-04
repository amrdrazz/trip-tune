const { env } = require("../config/env");

const notFound = (req, res) => res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;
  if (err.name === "CastError") { status = 400; message = "Invalid id"; }
  if (err.code === 11000) { status = 409; message = "Already exists"; }
  if (err.type === "entity.parse.failed") { status = 400; message = "Invalid JSON body"; }
  if (status >= 500) {
    if (!env.isTest) console.error(err);
    message = "Server error";
  }
  res.status(status).json({ message, ...(err.details ? { details: err.details } : {}) });
};

module.exports = { notFound, errorHandler };
