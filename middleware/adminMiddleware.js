const adminMiddleware = (req, res, next) => {
  // Assuming that user information (including role) is attached to req.user
  // by a preceding authentication middleware (e.g., from auth.js).
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied: Admin role required' });
  }
  next();
};

export default adminMiddleware;
