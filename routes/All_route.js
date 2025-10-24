import express from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

import productRoute from "./productRoute.js";
import categoryRoute from "./categoryRoute.js";
import comboSetItemsRoutes from "./comboSetItemsRoute.js";
import comboSetsRoutes from "./comboSetsRoute.js";
import promotionRoutes from "./promotionRoute.js";
import orderRoute from "./orderRoute.js";
import orderItemRoute from "./orderItemRoute.js";
import addressRoute from "./addressRoute.js";
import authRoute from "./authRoute.js";
import meRoute from "./meRoute.js";
import userRoute from "./userRoute.js";
import auditLogRoute from "./auditLogRoute.js";
import cartRoute from "./cartRoute.js";
import productOptionRoute from "./productOptionRoute.js";
import paymentRoutes from "./paymentRoutes.js";

dotenv.config();

const protect = (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      // Get token from header
      token = req.headers.authorization.split(" ")[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Attach user to the request with all required fields
      req.user = {
        id: decoded.userId,
        user_id: decoded.userId,
        userId: decoded.userId,
        full_name: decoded.full_name || `User ${decoded.userId}`,
        email: decoded.email || '',
        role: decoded.role || 'user',
        username: decoded.full_name || `user_${decoded.userId}`
      };
      
      next();
    } catch (error) {
      console.error(error);
      return res.status(401).json({ message: "Not authorized, token failed" });
    }
  }

  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }
};

const router = express.Router();

router.use("/api/products", productRoute);
router.use("/api/categories", categoryRoute);
router.use("/api/payments", protect, paymentRoutes);
router.use("/api/combo-set-items", comboSetItemsRoutes);
router.use("/api/combo-sets", comboSetsRoutes);
router.use("/api/promotions", promotionRoutes);
router.use("/api/orders", orderRoute);
router.use(orderItemRoute);
router.use("/api/addresses", protect, addressRoute); // Protected route
router.use("/auth", authRoute);
router.use("/api/me", protect, meRoute); // Protected route
router.use("/api/users", userRoute);
router.use("/api/logs", auditLogRoute);
router.use("/api/cart", protect, cartRoute);
router.use("/api/options", protect, productOptionRoute);
// Mount payment routes under /api/payments
router.use("/api/payments", protect, paymentRoutes); // Protected route

export default router;
