// Wraps an async route handler so rejections are forwarded to Express's
// error-handling middleware via next(err) instead of crashing the process.
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
module.exports = asyncHandler;