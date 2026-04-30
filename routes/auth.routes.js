

import express from "express";
import { login, signup,changePassword , updateUserController, manualLogout, getUserSessionLogs, createUserController, getAllUsersController, deleteUserController, updateUserlistController} from "../controllers/auth.controller.js";
import { verifyToken } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/signin", login);
router.post("/signup", signup);
router.post("/change-password", verifyToken, changePassword);
router.put("/update-user", updateUserController);

router.post("/logout", verifyToken, manualLogout);

router.get(
  "/session-logs/:userId",
  verifyToken,
  getUserSessionLogs
);
router.post("/create-user", createUserController);
router.get("/get-users", getAllUsersController);
router.delete("/delete-user/:id", deleteUserController);
router.put("/update-user/:id", updateUserlistController);
export default router;