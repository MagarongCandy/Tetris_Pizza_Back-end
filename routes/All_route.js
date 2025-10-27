import express from "express";
import { authorize } from "../middleware/auth.js";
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


const router = express.Router();

router.use("/api/products", productRoute);
router.use("/api/categories", categoryRoute);
router.use("/api/payments", authorize(), paymentRoutes);
router.use("/api/combo-set-items", comboSetItemsRoutes);
router.use("/api/combo-sets", comboSetsRoutes);
router.use("/api/promotions", promotionRoutes);
router.use("/api/orders", orderRoute);
router.use(orderItemRoute);
router.use("/api/addresses", authorize(), addressRoute); // Protected route
router.use("/auth", authRoute);
router.use("/api/me", authorize(), meRoute); // Protected route
router.use("/api/users", userRoute);
router.use("/api/logs", auditLogRoute);
router.use("/api/cart", authorize(), cartRoute);
router.use("/api/options", authorize(), productOptionRoute);
// Mount payment routes under /api/payments
router.use("/api/payments", authorize(), paymentRoutes); // Protected route

export default router;
