// Multer-based image upload for product images. Files are streamed to disk
// under uploads/products with randomized UUID names; only JPEG/PNG/WEBP up to
// 5MB each (max 10 per request) are accepted.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const ApiError = require("../utils/ApiError");
const UPLOAD_DIR = path.resolve(process.cwd(), "uploads", "products");
// Ensure the upload directory exists before multer tries to write into it
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 10;
const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  // Random UUID filenames prevent collisions and path-guessing
  filename: (req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${MIME_TO_EXT[file.mimetype]}`),
});
// Whitelist check on the declared MIME type (client-supplied, not sniffed)
const fileFilter = (req, file, cb) => {
  if (MIME_TO_EXT[file.mimetype]) return cb(null, true);
  cb(ApiError.badRequest("Only JPEG, PNG and WEBP images are allowed"));
};
const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
});
const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: "Image is too large (max 5MB)",
  LIMIT_FILE_COUNT: `Too many files (max ${MAX_FILES})`,
  LIMIT_UNEXPECTED_FILE: "Unexpected file field",
};
// Converts multer errors into ApiError responses with friendly messages
const wrapUpload = (handler) => (req, res, next) => {
  handler(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return next(
        ApiError.badRequest(MULTER_MESSAGES[err.code] || err.message)
      );
    }
    next(err);
  });
};
const uploadProductImages = wrapUpload(upload.array("images", MAX_FILES));
const uploadSingleImage = wrapUpload(upload.single("image"));
module.exports = { uploadProductImages, uploadSingleImage, UPLOAD_DIR };