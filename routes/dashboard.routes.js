

import express from "express";
import { verifyToken } from "../middleware/auth.middleware.js";
import { getCustomersCountController, getExpiringTodayController, getPlansCountController, getProductCountController, getStockCountController, getStockEntryCountController, getUsersCountController } from "../controllers/dashboard.controller.js";

const router = express.Router();

router.get("/product/count", getProductCountController);
router.get("/users-count", getUsersCountController);
router.get("/plans-count", getPlansCountController);
router.get("/customers-count", getCustomersCountController);
router.get("/expiring-today", getExpiringTodayController);


router.get("/get-stock-count-controller", getStockCountController);
router.get("/get-stock-entry-count", getStockEntryCountController);



export default router;