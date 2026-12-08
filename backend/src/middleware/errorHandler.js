function notFound(_req, res) {
  res.status(404).json({ message: 'API route not found' });
}

function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error.name === 'MulterError') {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    const isProfileImage = error.field === 'image';
    return res.status(tooLarge ? 413 : 400).json({
      message: tooLarge
        ? isProfileImage ? 'Profile images must be 3 MB or smaller' : 'Resume files must be 5 MB or smaller'
        : isProfileImage ? 'Profile image upload was not accepted' : 'Resume upload was not accepted',
    });
  }
  if (error.message === 'Resume must be a PDF file') {
    return res.status(400).json({ message: error.message });
  }
  if (error.message === 'Profile image must be a PNG, JPEG, or WebP file') {
    return res.status(400).json({ message: error.message });
  }
  if (error.code === 11000) {
    return res.status(409).json({ message: 'That email or public profile address is already in use' });
  }
  if (error.name === 'ValidationError') {
    return res.status(400).json({ message: error.message });
  }
  if (error.name === 'CastError') {
    return res.status(400).json({ message: 'The requested identifier is invalid' });
  }
  if (process.env.NODE_ENV !== 'production') {
    console.error(error);
  }
  return res.status(500).json({ message: 'An unexpected server error occurred' });
}

module.exports = { notFound, errorHandler };
