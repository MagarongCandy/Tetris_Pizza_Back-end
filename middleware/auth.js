import jwt from "jsonwebtoken";

// Middleware to verify JWT and authorize based on roles
export const authorize = (allowedRoles) => {
  return (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized: No token provided" });
    }

    const token = authHeader.split(" ")[1];

    try {
      // Verify and decode the token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Check if the user's role is in the list of allowed roles
      if (allowedRoles && allowedRoles.length > 0) {
        const userRole = decoded.role;
        if (!userRole || !allowedRoles.includes(userRole)) {
          return res.status(403).json({ message: "Forbidden: You do not have the required role" });
        }
      }

      // Handle different JWT payload structures
      const userId = decoded.id || decoded.user_id || decoded.userId;
      
      // Create a consistent user object with full_name support
      req.user = {
        id: userId,
        user_id: userId, // For backward compatibility
        userId: userId,  // For backward compatibility
        full_name: decoded.full_name || null,
        email: decoded.email || null,
        role: decoded.role || 'user',
        // Include all other token fields
        ...decoded
      };
      
      // For backward compatibility, add username as an alias to full_name or email
      req.user.username = req.user.full_name || req.user.email?.split('@')[0] || `user_${userId}`;
      
      // Clean up any undefined values
      Object.keys(req.user).forEach(key => {
        if (req.user[key] === undefined) {
          delete req.user[key];
        }
      });
      
      // Proceed to the next middleware
      next();

    } catch (error) {
      if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
        return res.status(401).json({ message: "Unauthorized: Invalid or expired token" });
      }
      console.error("Authorization error:", error);
      return res.status(500).json({ message: "Internal Server Error" });
    }
  };
};
