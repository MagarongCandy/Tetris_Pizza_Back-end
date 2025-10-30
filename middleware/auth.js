import jwt from "jsonwebtoken";
import database from "../services/database.js";
// Middleware to verify JWT and authorize based on roles
export const authorize = (allowedRoles) => {
    return async (req, res, next) => {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res
                .status(401)
                .json({ message: "Unauthorized: No token provided" });
        }

        const token = authHeader.split(" ")[1];

        try {
            // Verify and decode the token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            // Handle different JWT payload structures and ensure consistent userId
            const userId = decoded.userId || decoded.user_id || decoded.id;

            const result = await database.query(
                `SELECT * FROM users WHERE user_id=$1`,
                [userId],
            );

            if (result.rows.length === 0) {
                return res
                    .status(404)
                    .json({ message: "ไม่พบที่อยูที่คุณค้นหา" });
            }

            const real = result.rows[0];

            // Check if the user's role is in the list of allowed roles
            const userRole = real.role || 'user'; // Default to 'user' if role is null/undefined

            // Check if the user's role is in the list of allowed roles
            if (allowedRoles && allowedRoles.length > 0) {
                if (!allowedRoles.includes(userRole)) {
                    return res.status(403).json({
                        message: "Forbidden: You do not have the required role",
                    });
                }
            }

            // Create a consistent user object with all necessary fields
            req.user = {
                userId: real.user_id,
                email: real.email,
                fullName: real.full_name,
                role: userRole,
                // Add any other user fields you need in your routes
            };
            
            // Continue to the next middleware/route handler
            const { role: _, ...decodedWithoutRole } = decoded;
            
            req.user = {
                id: userId,
                user_id: userId, // For backward compatibility
                userId: userId, // For backward compatibility
                full_name: real.full_name || null,
                email: real.email || null,
                order_type: real.order_type, // Add order_type
                role: userRole,
                // Include other token fields except role
                ...decodedWithoutRole,
            };

            // For backward compatibility, add username as an alias to full_name or email
            req.user.username =
                req.user.full_name ||
                req.user.email?.split("@")[0] ||
                `user_${userId}`;

            // Clean up any undefined values
            Object.keys(req.user).forEach((key) => {
                if (req.user[key] === undefined) {
                    delete req.user[key];
                }
            });

            // Proceed to the next middleware
            next();
        } catch (error) {
            if (
                error.name === "JsonWebTokenError" ||
                error.name === "TokenExpiredError"
            ) {
                return res.status(401).json({
                    message: "Unauthorized: Invalid or expired token",
                });
            }
            console.error("Authorization error:", error);
            return res.status(500).json({ message: "Internal Server Error" });
        }
    };
};