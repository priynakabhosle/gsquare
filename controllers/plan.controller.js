import db from "./../database/db.js"


export const createPlanController = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: "failed",
        message: "Unauthorized",
      });
    }

    const { plan_name, description, validity_days, amount, status } = req.body;

    /* ================= VALIDATION ================= */

    if (!plan_name || !validity_days || !amount) {
      return res.json({
        api_status: "failed",
        message: "Required fields missing",
      });
    }

    connection = await db.getConnection();

    const [result] = await connection.execute(
      `INSERT INTO plans 
      (plan_name, description, validity_days, amount, status) 
      VALUES (?, ?, ?, ?, ?)`,
      [
        plan_name,
        description || null,
        validity_days,
        amount,
        status || "active",
      ]
    );

    connection.release();

    return res.json({
      api_status: "success",
      message: "Plan created successfully",
      data: { plan_id: result.insertId },
    });
  } catch (error) {
    if (connection) connection.release();

    console.error(error);

    return res.json({
      api_status: "failed",
      message: "Something went wrong",
    });
  }
};


export const getPlansController = async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT * FROM plans ORDER BY plan_id DESC
    `);

    return res.json({
      api_status: "success",
      data: rows,
    });
  } catch (error) {
    console.error(error);
    return res.json({
      api_status: "failed",
      message: "Failed to fetch plans",
    });
  }
};


export const togglePlanStatusController = async (req, res) => {
  try {
    const { plan_id } = req.params;

    const [plan] = await db.execute(
      `SELECT status FROM plans WHERE plan_id = ?`,
      [plan_id]
    );

    if (!plan.length) {
      return res.json({
        api_status: "not_found",
        message: "Plan not found",
      });
    }

    const newStatus = plan[0].status === "active" ? "inactive" : "active";

    await db.execute(
      `UPDATE plans SET status = ? WHERE plan_id = ?`,
      [newStatus, plan_id]
    );

    return res.json({
      api_status: "success",
      message: "Status updated",
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Failed to update status",
    });
  }
};


export const updatePlanController = async (req, res) => {
  try {
    const { plan_id } = req.params;
    const { plan_name, description, validity_days, amount, status } = req.body;

    if (!plan_name || !validity_days || !amount) {
      return res.json({
        api_status: "failed",
        message: "Required fields missing",
      });
    }

    await db.execute(
      `UPDATE plans 
       SET plan_name=?, description=?, validity_days=?, amount=?, status=? 
       WHERE plan_id=?`,
      [plan_name, description, validity_days, amount, status, plan_id]
    );

    return res.json({
      api_status: "success",
      message: "Plan updated",
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Update failed",
    });
  }
};