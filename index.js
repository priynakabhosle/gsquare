import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/auth.routes.js";
import planRoutes from "./routes/plan.routes.js"
import productRoutes from "./routes/product.routes.js"
import customerRoutes from "./routes/customer.routes.js"
import dashboardRoutes from "./routes/dashboard.routes.js"
import { locationGuard } from "./middleware/locationGuard.middleware.js";
import { verifyToken } from "./middleware/auth.middleware.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// ✅ ADD THIS
app.use('/uploads', express.static('uploads'));

app.use("/auth", authRoutes);
app.use("/api", planRoutes);
app.use("/api", productRoutes);
app.use("/api", customerRoutes);
app.use("/api", dashboardRoutes);
app.use("/api", verifyToken, locationGuard);

app.get("/", (req, res) => {
  res.send("Backend running...");
});

app.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});


