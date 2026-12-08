const multer = require('multer');

const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new Error('Profile image must be a PNG, JPEG, or WebP file'));
    }
    return callback(null, true);
  },
});

module.exports = upload;
