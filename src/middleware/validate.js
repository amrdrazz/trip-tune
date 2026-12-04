const AppError = require("../utils/AppError");

// validate(schema, "body" | "query" | "params")
module.exports = (schema, source = "body") => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return next(new AppError(400, "Validation error", details));
  }
  // Express 5 makes req.query read-only, so keep the parsed copy separately.
  req.valid = { ...(req.valid || {}), [source]: result.data };
  next();
};
