import db from "./../database/db.js"

export const getProductCountController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(`
      SELECT COUNT(*) AS total_products 
      FROM product
    `);

    return res.status(200).json({
      api_status: "success",
      total_products: result[0].total_products,
    });
  } catch (error) {
    console.error("Product Count Error:", error);

    return res.status(500).json({
      api_status: "failed",
      message: "Something went wrong",
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getUsersCountController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(
      `SELECT COUNT(*) AS total_users FROM users`
    );

    return res.status(200).json({
      api_status: "success",
      total_users: result[0].total_users,
    });
  } catch (error) {
    return res.status(500).json({
      api_status: "failed",
      message: "Error fetching users count",
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getPlansCountController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(
      `SELECT COUNT(*) AS total_category FROM categories`
    );

    return res.status(200).json({
      api_status: "success",
      total_category: result[0].total_category,
    });
  } catch (error) {
    return res.status(500).json({
      api_status: "failed",
      message: "Error fetching category count",
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getStockCountController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(`
      SELECT COALESCE(SUM(qty_out), 0) AS total_stock_out
      FROM stock
    `);

    return res.json({
      api_status: "success",
      total_stock_out: result[0].total_stock_out,
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Error fetching stock out",
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getCustomersCountController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(
      `SELECT COUNT(*) AS total_customers FROM customer_data`
    );

    return res.status(200).json({
      api_status: "success",
      total_customers: result[0].total_customers,
    });
  } catch (error) {
    return res.status(500).json({
      api_status: "failed",
      message: "Error fetching customers count",
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getExpiringTodayController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(`
      SELECT COUNT(*) AS count
      FROM customer_prod_map
      WHERE DATE(end_date) = CURDATE()
    `);

    return res.status(200).json({
      api_status: "success",
      count: result[0]?.count || 0,
    });
  } catch (error) {
    console.error("EXPIRING ERROR:", error); // 👈 ADD THIS

    return res.status(500).json({
      api_status: "failed",
      message: error.message, // 👈 show real error
    });
  } finally {
    if (connection) connection.release();
  }
};


export const getStockEntryCountController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [result] = await connection.query(`
      SELECT COALESCE(SUM(qty_in), 0) AS total_stock_in
      FROM stock
    `);

    return res.json({
      api_status: "success",
      total_stock_in: result[0].total_stock_in,
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Error fetching stock in",
    });
  } finally {
    if (connection) connection.release();
  }
};
