

import express from "express";
import { verifyToken } from "../middleware/auth.middleware.js";
import { createCustomerController, deviceRepairAction, getActivePlansController, getActiveProductsController, getAllCustomers, getAvailableProductQtyController, getCustomerProductMapping, getCustomerSimMapping, getDeviceHistory, getDeviceManagementList, getReturnDeviceManagementList, getUnderMaintenanceDevices, updateDeviceStatus } from "../controllers/customer.controller.js";

const router = express.Router();


router.get("/getActiveProducts", verifyToken, getActiveProductsController);

router.get(
  "/getAvailableProductQty/:product_id",
  verifyToken,
  getAvailableProductQtyController
);

router.get("/getActivePlans", verifyToken, getActivePlansController);
router.get("/getAllCustomers", verifyToken, getAllCustomers);
router.get("/get-customer-simmapping", verifyToken, getCustomerSimMapping);
router.get("/get-device-management-list", verifyToken, getDeviceManagementList);
router.get("/get-return-device-management-list", verifyToken, getReturnDeviceManagementList);
router.get("/get-customer-product-mapping/:cust_id", verifyToken, getCustomerProductMapping);
router.get("/get-undermaintenance-device", verifyToken, getUnderMaintenanceDevices);
router.post("/createCustomer", verifyToken, createCustomerController);
router.post("/update-device-status", verifyToken, updateDeviceStatus);
router.get("/device-history", verifyToken, getDeviceHistory);
router.put("/device-repair-action", verifyToken, deviceRepairAction);


export default router;