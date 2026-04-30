import express from "express";
import { verifyToken } from "../middleware/auth.middleware.js";

import {
  createProductController,
  getProductsController,
  toggleProductStatusController,
  updateProductController,
  addProductQtyController,
  getProductQtyByProductIdController,
  getProductsWithDeviceCounts,
  getDevicesByProductAndType,
  createProductTypeController,
  getProductTypesController,
  createCategoryController,
  getCategoriesController,
  createVendorController,
  getVendorsController,
  getInwardController,
  createInwardController,
  getStockController,
  getStockWithSummary,
  getStockDetails,
  getProductsByCategory,
  getVendorsByProduct,
  getAvailableSerials,
  assignAssets,
  getAssignedAssets,
} from "../controllers/product.controller.js";
import { upload } from '../middleware/upload.js';
const router = express.Router();

// router.post("/createProduct", verifyToken, createProductController);
// router.get("/getProducts", verifyToken, getProductsController);
router.put(
  "/toggleProductStatus/:product_id",
  verifyToken,
  toggleProductStatusController,
);
router.put("/updateProduct/:product_id", verifyToken, updateProductController);

router.post("/addProductQty", verifyToken, addProductQtyController);

router.get("/getProductQty/:product_id",verifyToken,getProductQtyByProductIdController);
router.get("/get-productsWithDevice-counts",verifyToken,getProductsWithDeviceCounts);
router.get("/get-device-list",verifyToken,getDevicesByProductAndType);

router.post("/createProductType", verifyToken, createProductTypeController);
router.get("/getProductTypes",verifyToken, getProductTypesController);

router.post("/createCategory",verifyToken, createCategoryController);
router.get("/getCategories", verifyToken, getCategoriesController);

router.post("/createProduct",verifyToken, createProductController);
router.get("/getProducts",verifyToken, getProductsController);

router.post("/createVendor", verifyToken, createVendorController);
router.get("/getVendors", verifyToken, getVendorsController);

router.post("/createInward",verifyToken, createInwardController);
router.get("/getInward",verifyToken,  getInwardController);

router.get("/get-stock",verifyToken,  getStockController);
router.get("/getstock-with-summary",verifyToken,  getStockWithSummary);

// router.get("/get-stock-details", verifyToken, getStockDetails);
router.get("/get-stock-details/:product_id", verifyToken, getStockDetails);

router.get('/products-by-category/:category_id', getProductsByCategory);
router.get('/vendors-by-product/:product_id', getVendorsByProduct);

router.get('/available-serials/:product_id', getAvailableSerials);

router.post('/assign-assets',upload.array('files'), verifyToken, assignAssets);

router.get('/assigned-assets/:user_id', verifyToken, getAssignedAssets);
export default router;
