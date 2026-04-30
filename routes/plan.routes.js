

import express from "express";
import { verifyToken } from "../middleware/auth.middleware.js";
import { createPlanController, getPlansController, togglePlanStatusController, updatePlanController } from "../controllers/plan.controller.js";

const router = express.Router();


router.post("/createPlan", verifyToken ,createPlanController);
router.get("/getPlans", verifyToken ,getPlansController);
router.put("/togglePlanStatus/:plan_id", verifyToken ,togglePlanStatusController);
router.put("/updatePlan/:plan_id", verifyToken ,updatePlanController);


export default router;