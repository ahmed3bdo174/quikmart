// Request validation middleware factory. Validates params/query/body against
// zod schemas and replaces them with the parsed (coerced/stripped) values.
const ApiError = require("../utils/ApiError");
const LOCATIONS = ["params", "query", "body"];
// defineProperty replaces req.params/query/body wholesale; a plain assignment
// would fail because Express defines them as getters on the request prototype
const setRequestValue = (req, location, value) => {
  Object.defineProperty(req, location, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
};
const validate = (schemas) => (req, res, next) => {
  // Collects errors across all locations so the client sees every problem at once
  const errors = [];
  for (const location of LOCATIONS) {
    const schema = schemas[location];
    if (!schema) continue;
    const result = schema.safeParse(req[location]);
    if (result.success) {
      setRequestValue(req, location, result.data);
    } else {
      for (const issue of result.error.issues) {
        errors.push({
          location,
          path: issue.path.join("."),
          message: issue.message,
        });
      }
    }
  }
  if (errors.length > 0) {
    return next(ApiError.badRequest("Validation failed", errors));
  }
  next();
};
module.exports = { validate };