import db from "./../database/db.js"

export const getActiveProductsController = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT product_id, product_name 
       FROM products 
       WHERE status = 'active'
       ORDER BY product_name ASC`
    );

    return res.json({
      api_status: "success",
      data: rows,
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Failed to fetch products",
    });
  }
};


export const getAvailableProductQtyController = async (req, res) => {
  try {
    const { product_id } = req.params;

    if (!product_id) {
      return res.json({
        api_status: "failed",
        message: "Product ID required",
      });
    }

    const [rows] = await db.execute(
      `SELECT prod_qty_id, serial_no 
       FROM product_qty 
       WHERE product_id = ? AND status = 'na'
       ORDER BY prod_qty_id ASC`,
      [product_id]
    );

    return res.json({
      api_status: "success",
      data: rows,
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Failed to fetch available serials",
    });
  }
};


export const getActivePlansController = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT plan_id, plan_name, validity_days, amount 
       FROM plans 
       WHERE status = 'active'
       ORDER BY plan_name ASC`
    );

    return res.json({
      api_status: "success",
      data: rows,
    });
  } catch (error) {
    return res.json({
      api_status: "failed",
      message: "Failed to fetch plans",
    });
  }
};


export const createCustomerController1 = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: "failed",
        message: "Unauthorized",
      });
    }

    const { userId } = user;

    const {
      customer_name,
      phone,
      email,
      address,
      mappings = [],
    } = req.body;

    /* ================= BASIC VALIDATION ================= */

    if (!customer_name || !phone) {
      return res.json({
        api_status: "failed",
        message: "Customer name & phone are required",
      });
    }

    if (!mappings.length) {
      return res.json({
        api_status: "failed",
        message: "At least one product mapping required",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ================= INSERT CUSTOMER ================= */

    const [custRes] = await connection.execute(
      `INSERT INTO customer_data 
      (customer_name, phone, email, address, created_by)
      VALUES (?, ?, ?, ?, ?)`,
      [customer_name, phone, email || null, address || null, userId]
    );

    const cust_id = custRes.insertId;

    /* ================= PROCESS EACH ROW ================= */

    for (const item of mappings) {
      const {
        product_id,
        prod_qty_id,
        plan_id,
        mobile_numbers = [],
      } = item;

      /* ================= VALIDATION ================= */

      if (!product_id || !prod_qty_id || !plan_id) {
        throw new Error("Invalid product mapping data");
      }

      if (!mobile_numbers.length) {
        throw new Error("SIM numbers required");
      }

      // 🔹 Check duplicate SIM in request
      const uniqueSims = new Set(mobile_numbers);
      if (uniqueSims.size !== mobile_numbers.length) {
        throw new Error("Duplicate SIM numbers in request");
      }

      // 🔹 Check serial already assigned
      const [serialCheck] = await connection.execute(
        `SELECT status FROM product_qty WHERE prod_qty_id = ?`,
        [prod_qty_id]
      );

      if (!serialCheck.length) {
        throw new Error("Invalid serial selected");
      }

      if (serialCheck[0].status === "active") {
        throw new Error("Serial already assigned");
      }

      // 🔹 Check SIM already exists (DB level)
      for (const sim of mobile_numbers) {
        const [simCheck] = await connection.execute(
          `SELECT sim_number FROM customer_sim_map 
           WHERE sim_number = ? AND status = 'active'`,
          [sim]
        );

        if (simCheck.length) {
          throw new Error(`SIM ${sim} already in use`);
        }
      }

      /* ================= INSERT PRODUCT MAP ================= */

      await connection.execute(
        `INSERT INTO customer_prod_map 
        (cust_id, product_id, prod_qty_id, plan_id, status, created_by)
        VALUES (?, ?, ?, ?, 'active', ?)`,
        [cust_id, product_id, prod_qty_id, plan_id, userId]
      );

      /* ================= INSERT SIM MAP ================= */

      for (const sim of mobile_numbers) {
        await connection.execute(
          `INSERT INTO customer_sim_map 
          (cust_id, prod_qty_id, product_id, plan_id, sim_number, status, created_by)
          VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          [cust_id, prod_qty_id, product_id, plan_id, sim, userId]
        );
      }

      /* ================= UPDATE SERIAL STATUS ================= */

      await connection.execute(
        `UPDATE product_qty 
         SET status = 'active'
         WHERE prod_qty_id = ?`,
        [prod_qty_id]
      );
    }

    /* ================= COMMIT ================= */

    await connection.commit();
    connection.release();

    return res.json({
      api_status: "success",
      message: "Customer created successfully",
      data: { cust_id },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    console.error(error);

    return res.json({
      api_status: "failed",
      message: error.message || "Transaction failed",
    });
  }
};
export const createCustomerController = async (req, res) => {
  let connection;

  try {
    const user = req.user;
    if (!user) {
      return res.json({ api_status: "failed", message: "Unauthorized" });
    }

    const { userId } = user;
    const { customer_name, phone, email, address, mappings = [] } = req.body;

    if (!customer_name || !phone) {
      return res.json({
        api_status: "failed",
        message: "Customer name & phone required",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [custRes] = await connection.execute(
      `INSERT INTO customer_data (customer_name, phone, email, address, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [customer_name, phone, email || null, address || null, userId]
    );

    const cust_id = custRes.insertId;

    for (const item of mappings) {
      const {
        product_id,
        prod_qty_id,
        plan_id,
        start_date,
        end_date,
        mobile_numbers,
      } = item;

      if (!start_date || !end_date) throw new Error("Dates required");

      if (new Date(end_date) <= new Date(start_date)) {
        throw new Error("Invalid date range");
      }

      // serial check
      const [serialCheck] = await connection.execute(
        `SELECT status FROM product_qty WHERE prod_qty_id = ?`,
        [prod_qty_id]
      );

      if (serialCheck[0]?.status === "active") {
        throw new Error("Serial already assigned");
      }

      // SIM validation
      for (const sim of mobile_numbers) {
        const [exists] = await connection.execute(
          `SELECT sim_number FROM customer_sim_map WHERE sim_number = ? AND status='active'`,
          [sim]
        );
        if (exists.length) throw new Error(`SIM ${sim} already used`);
      }

      // insert product map
      await connection.execute(
        `INSERT INTO customer_prod_map 
        (cust_id, product_id, prod_qty_id, plan_id, start_date, end_date, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
        [
          cust_id,
          product_id,
          prod_qty_id,
          plan_id,
          start_date,
          end_date,
          userId,
        ]
      );

      // insert sims
      for (const sim of mobile_numbers) {
        await connection.execute(
          `INSERT INTO customer_sim_map 
          (cust_id, prod_qty_id, product_id, plan_id, sim_number, status, created_by)
          VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          [cust_id, prod_qty_id, product_id, plan_id, sim, userId]
        );
      }

      // update serial
      await connection.execute(
        `UPDATE product_qty SET status='active' WHERE prod_qty_id=?`,
        [prod_qty_id]
      );
    }

    await connection.commit();
    connection.release();

    return res.json({
      api_status: "success",
      message: "Customer created",
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    return res.json({
      api_status: "failed",
      message: err.message,
    });
  }
};



export const getAllCustomers = async (req, res) => {
  try {
    const query = `
      SELECT 
        cust_id,
        customer_name,
        phone,
        email,
        address,
        created_by,
        created_at,
        updated_at
      FROM customer_data
      ORDER BY cust_id DESC
    `;

    const [rows] = await db.execute(query);

    if (!rows || rows.length === 0) {
      return res.status(200).json({
        api_status: "not_found",
        message: "No customers found",
        data: [],
      });
    }

    return res.status(200).json({
      api_status: "success",
      message: "Customers fetched successfully",
      data: rows,
    });
  } catch (error) {
    console.error("Error fetching customers:", error);
    return res.status(500).json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};




export const getCustomerProductMapping = async (req, res) => {
  try {
    const { cust_id } = req.params;

    /* ================= VALIDATION ================= */
    if (!cust_id) {
      return res.status(400).json({
        api_status: "failed",
        message: "Customer ID is required",
      });
    }

    /* ================= QUERY ================= */
    const query = `
      SELECT 
        cpm.cust_prod_map_id,
        cpm.cust_id,
        cpm.product_id,
        p.product_name,
        p.description AS product_description,

        cpm.prod_qty_id,
        pq.serial_no,
        pq.status AS qty_status,

        cpm.plan_id,
        pl.plan_name,
        pl.amount,
        pl.validity_days,

        cpm.start_date,
        cpm.end_date,
        cpm.status,

        cpm.created_at

      FROM customer_prod_map cpm

      LEFT JOIN products p 
        ON cpm.product_id = p.product_id

      LEFT JOIN product_qty pq 
        ON cpm.prod_qty_id = pq.prod_qty_id

      LEFT JOIN plans pl 
        ON cpm.plan_id = pl.plan_id

      WHERE cpm.cust_id = ?
      ORDER BY cpm.cust_prod_map_id DESC
    `;

    const [rows] = await db.execute(query, [cust_id]);

    /* ================= RESPONSE ================= */
    if (!rows || rows.length === 0) {
      return res.status(200).json({
        api_status: "not_found",
        message: "No mapped products found for this customer",
        data: [],
      });
    }

    return res.status(200).json({
      api_status: "success",
      message: "Customer product mapping fetched successfully",
      data: rows,
    });
  } catch (error) {
    console.error("Error fetching customer product mapping:", error);
    return res.status(500).json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};




export const getCustomerSimMapping = async (req, res) => {
  try {
    const { cust_id, product_id, prod_qty_id, plan_id } = req.query;

    /* ================= VALIDATION ================= */
    if (!cust_id || !product_id || !prod_qty_id || !plan_id) {
      return res.status(400).json({
        api_status: "failed",
        message: "All fields are required (cust_id, product_id, prod_qty_id, plan_id)",
      });
    }

    /* ================= QUERY ================= */
    const query = `
      SELECT 
        csm.cust_sim_id,
        csm.cust_id,
        csm.product_id,
        p.product_name,

        csm.prod_qty_id,
        pq.serial_no,

        csm.plan_id,
        pl.plan_name,

        csm.sim_number,
        csm.status,
        csm.created_at

      FROM customer_sim_map csm

      LEFT JOIN products p 
        ON csm.product_id = p.product_id

      LEFT JOIN product_qty pq 
        ON csm.prod_qty_id = pq.prod_qty_id

      LEFT JOIN plans pl 
        ON csm.plan_id = pl.plan_id

      WHERE 
        csm.cust_id = ?
        AND csm.product_id = ?
        AND csm.prod_qty_id = ?
        AND csm.plan_id = ?

      ORDER BY csm.cust_sim_id DESC
    `;

    const [rows] = await db.execute(query, [
      cust_id,
      product_id,
      prod_qty_id,
      plan_id,
    ]);

    /* ================= RESPONSE ================= */
    if (!rows || rows.length === 0) {
      return res.status(200).json({
        api_status: "not_found",
        message: "No SIM mapping found",
        data: [],
      });
    }

    return res.status(200).json({
      api_status: "success",
      message: "SIM mapping fetched successfully",
      data: rows,
    });
  } catch (error) {
    console.error("Error fetching SIM mapping:", error);
    return res.status(500).json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};





export const getDeviceManagementList = async (req, res) => {
  try {
    const query = `
      SELECT 
        pq.prod_qty_id,
        pq.serial_no,
        pq.status AS device_status,

        p.product_id,
        p.product_name,

        cpm.cust_prod_map_id,
        cpm.start_date,
        cpm.end_date,
        cpm.status AS mapping_status,

        c.cust_id,
        c.customer_name,
        c.phone AS customer_phone,

        pl.plan_id,
        pl.plan_name,
        pl.validity_days,
        pl.amount,

        csm.cust_sim_id,
        csm.sim_number,
        csm.status AS sim_status

      FROM product_qty pq

      LEFT JOIN products p 
        ON pq.product_id = p.product_id

LEFT JOIN customer_prod_map cpm 
  ON pq.prod_qty_id = cpm.prod_qty_id
  AND pq.status != 'na'

      LEFT JOIN customer_data c 
        ON cpm.cust_id = c.cust_id

      LEFT JOIN plans pl 
        ON cpm.plan_id = pl.plan_id

      LEFT JOIN customer_sim_map csm
        ON pq.prod_qty_id = csm.prod_qty_id

      ORDER BY 
        cpm.end_date IS NULL,
        cpm.end_date ASC
    `;

    const [rows] = await db.execute(query);

    /* ================= GROUP BY DEVICE ================= */
    const deviceMap = {};

    for (const row of rows) {
      const key = row.prod_qty_id;

      if (!deviceMap[key]) {
        deviceMap[key] = {
          prod_qty_id: row.prod_qty_id,
          serial_no: row.serial_no,
          device_status: row.device_status,

          product_id: row.product_id,
          product_name: row.product_name,

          cust_prod_map_id: row.cust_prod_map_id,
          start_date: row.start_date,
          end_date: row.end_date,
          mapping_status: row.mapping_status,

          cust_id: row.cust_id,
          customer_name: row.customer_name,
          customer_phone: row.customer_phone,

          plan_id: row.plan_id,
          plan_name: row.plan_name,
          validity_days: row.validity_days,
          amount: row.amount,

          sims: [],
        };
      }

      // 🔥 push SIM if exists
      if (row.cust_sim_id) {
        deviceMap[key].sims.push({
          cust_sim_id: row.cust_sim_id,
          sim_number: row.sim_number,
          sim_status: row.sim_status,
        });
      }
    }

    const result = Object.values(deviceMap);

    if (!result.length) {
      return res.json({
        api_status: "not_found",
        message: "No devices found",
        data: [],
      });
    }

    return res.json({
      api_status: "success",
      message: "Device list fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error fetching device list:", error);
    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};


export const getReturnDeviceManagementList1 = async (req, res) => {
  try {
    const query = `
      SELECT 
        pq.prod_qty_id,
        pq.serial_no,
        pq.status AS device_status,

        p.product_id,
        p.product_name,

        cpm.cust_prod_map_id,
        cpm.start_date,
        cpm.end_date,
        cpm.status AS mapping_status,

        c.cust_id,
        c.customer_name,
        c.phone AS customer_phone,

        pl.plan_id,
        pl.plan_name,
        pl.validity_days,
        pl.amount,

        csm.cust_sim_id,
        csm.sim_number,
        csm.status AS sim_status

      FROM product_qty pq

      LEFT JOIN products p 
        ON pq.product_id = p.product_id

      LEFT JOIN customer_prod_map cpm 
        ON pq.prod_qty_id = cpm.prod_qty_id
        AND cpm.status = 'inactive'

      LEFT JOIN customer_data c 
        ON cpm.cust_id = c.cust_id

      LEFT JOIN plans pl 
        ON cpm.plan_id = pl.plan_id

      LEFT JOIN customer_sim_map csm
        ON pq.prod_qty_id = csm.prod_qty_id

      WHERE pq.status = 'undermaintainance'
    `;

    const [rows] = await db.execute(query);

    /* ================= GROUP BY DEVICE ================= */
    const deviceMap = {};

    for (const row of rows) {
      const key = row.prod_qty_id;

      if (!deviceMap[key]) {
        deviceMap[key] = {
          prod_qty_id: row.prod_qty_id,
          serial_no: row.serial_no,
          device_status: row.device_status,

          product_id: row.product_id,
          product_name: row.product_name,

          cust_prod_map_id: row.cust_prod_map_id,
          start_date: row.start_date,
          end_date: row.end_date,
          mapping_status: row.mapping_status,

          cust_id: row.cust_id,
          customer_name: row.customer_name,
          customer_phone: row.customer_phone,

          plan_id: row.plan_id,
          plan_name: row.plan_name,
          validity_days: row.validity_days,
          amount: row.amount,

          sims: [],
        };
      }

      // push SIM if exists
      if (row.cust_sim_id) {
        deviceMap[key].sims.push({
          cust_sim_id: row.cust_sim_id,
          sim_number: row.sim_number,
          sim_status: row.sim_status,
        });
      }
    }

    const result = Object.values(deviceMap);

    if (!result.length) {
      return res.json({
        api_status: "not_found",
        message: "No devices found",
        data: [],
      });
    }

    return res.json({
      api_status: "success",
      message: "Device list fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error fetching device list:", error);
    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};


export const updateDeviceStatus1 = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: "failed",
        message: "Unauthorized",
      });
    }

    const { userId } = user;

    const {
      prod_qty_id,
      status,
      remark,
      cust_id,
      product_id,
    } = req.body;

    if (!prod_qty_id || !status) {
      return res.json({
        api_status: "failed",
        message: "Missing required fields",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ================= STATUS MAPPING ================= */
    let deviceStatus = status;
    let mappingStatus = status;

    if (status === "undermaintainance") {
      deviceStatus = "undermaintainance";
      mappingStatus = "inactive";
    }

    if (status === "na") {
      deviceStatus = "na";
      mappingStatus = "inactive";
    }

    if (status === "active") {
      deviceStatus = "active";
      mappingStatus = "active";
    }

    /* ================= GET OLD STATUS ================= */
    const [oldData] = await connection.execute(
      `SELECT status FROM product_qty WHERE prod_qty_id = ?`,
      [prod_qty_id]
    );

    if (!oldData.length) {
      await connection.rollback();
      return res.json({
        api_status: "not_found",
        message: "Device not found",
      });
    }

    const old_status = oldData[0].status;

    /* ================= GET MAPPING DETAILS ================= */
    const [mapData] = await connection.execute(
      `SELECT cust_id, product_id, plan_id 
       FROM customer_prod_map 
       WHERE prod_qty_id = ?
         AND product_id = ?
         AND cust_id = ?
         AND status = 'active'`,
      [prod_qty_id, product_id, cust_id]
    );

    const mapping = mapData[0] || {};

    /* ================= UPDATE product_qty ================= */
    await connection.execute(
      `UPDATE product_qty 
       SET status = ? 
       WHERE prod_qty_id = ?`,
      [deviceStatus, prod_qty_id]
    );

    /* ================= UPDATE customer_prod_map ================= */
    await connection.execute(
      `UPDATE customer_prod_map 
       SET status = ? 
       WHERE prod_qty_id = ?
         AND product_id = ?
         AND cust_id = ?
         AND status = 'active'`,
      [mappingStatus, prod_qty_id, product_id, cust_id]
    );

    /* ================= INSERT LOG ================= */
 await connection.execute(
  `INSERT INTO device_status_logs 
   (prod_qty_id, cust_id, product_id, plan_id, old_status, new_status, action_type, remark, changed_by)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [
    prod_qty_id,
    mapping.cust_id || cust_id || null,
    mapping.product_id || product_id || null,
    mapping.plan_id || null,
    old_status,
    deviceStatus,
    "sent_to_repair", // ✅ IMPORTANT
    remark || null,
    userId,
  ]
);

    await connection.commit();
    connection.release();

    return res.json({
      api_status: "success",
      message: "Device status updated successfully",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    console.error("Update Device Error:", error);

    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};

export const updateDeviceStatus = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: "failed",
        message: "Unauthorized",
      });
    }

    const { userId } = user;

    const {
      prod_qty_id,
      status,
      remark,
      cust_id,
      product_id,
    } = req.body;

    if (!prod_qty_id || !status) {
      return res.json({
        api_status: "failed",
        message: "Missing required fields",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ================= STATUS MAPPING ================= */
    let deviceStatus = status;
    let mappingStatus = status;

    if (status === "undermaintainance") {
      deviceStatus = "undermaintainance";
      mappingStatus = "inactive";
    }

    if (status === "na") {
      deviceStatus = "na";
      mappingStatus = "inactive";
    }

    if (status === "active") {
      deviceStatus = "active";
      mappingStatus = "active";
    }

    /* ================= GET OLD STATUS ================= */
    const [oldData] = await connection.execute(
      `SELECT status FROM product_qty WHERE prod_qty_id = ?`,
      [prod_qty_id]
    );

    if (!oldData.length) {
      await connection.rollback();
      return res.json({
        api_status: "not_found",
        message: "Device not found",
      });
    }

    const old_status = oldData[0].status;

    /* ================= GET MAPPING DETAILS ================= */
    const [mapData] = await connection.execute(
      `SELECT cust_id, product_id, plan_id 
       FROM customer_prod_map 
       WHERE prod_qty_id = ?
         AND product_id = ?
         AND cust_id = ?
         AND status = 'active'`,
      [prod_qty_id, product_id, cust_id]
    );

    const mapping = mapData[0] || {};

    const finalCustId = mapping.cust_id || cust_id || null;
    const finalProductId = mapping.product_id || product_id || null;
    const finalPlanId = mapping.plan_id || null;

    /* ================= UPDATE product_qty ================= */
    await connection.execute(
      `UPDATE product_qty 
       SET status = ? 
       WHERE prod_qty_id = ?`,
      [deviceStatus, prod_qty_id]
    );

    /* ================= UPDATE customer_prod_map ================= */
    await connection.execute(
      `UPDATE customer_prod_map 
       SET status = ? 
       WHERE prod_qty_id = ?
         AND product_id = ?
         AND cust_id = ?
         AND status = 'active'`,
      [mappingStatus, prod_qty_id, product_id, cust_id]
    );

    /* ================= INSERT LOG ================= */
    let actionType = null;

    if (status === "undermaintainance") {
      actionType = "sent_to_repair";
    } else if (status === "na") {
      actionType = "return_to_stock";
    } else if (status === "active") {
      actionType = "return_to_customer";
    }

    await connection.execute(
      `INSERT INTO device_status_logs 
       (prod_qty_id, cust_id, product_id, plan_id, old_status, new_status, action_type, remark, changed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        prod_qty_id,
        finalCustId,
        finalProductId,
        finalPlanId,
        old_status,
        deviceStatus,
        actionType,
        remark || null,
        userId,
      ]
    );

    /* ================= INSERT INTO DEVICE REPAIR ================= */
    if (status === "undermaintainance") {
      // 🔥 check existing active repair
      const [existingRepair] = await connection.execute(
        `SELECT repair_id 
         FROM device_repair 
         WHERE prod_qty_id = ? 
           AND status IN ('pending','in_progress')`,
        [prod_qty_id]
      );

      if (!existingRepair.length) {
        await connection.execute(
          `INSERT INTO device_repair 
           (prod_qty_id, cust_id, product_id, plan_id, issue_remark, status, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            prod_qty_id,
            finalCustId,
            finalProductId,
            finalPlanId,
            remark || null,
            "pending",
            userId,
          ]
        );
      }
    }

    await connection.commit();
    connection.release();

    return res.json({
      api_status: "success",
      message: "Device status updated successfully",
    });

  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    console.error("Update Device Error:", error);

    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};

export const getUnderMaintenanceDevices = async (req, res) => {
  try {
    const query = `
      SELECT 
        pq.prod_qty_id,
        pq.serial_no,
        pq.status AS device_status,

        p.product_id,
        p.product_name,

        cpm.cust_prod_map_id,
        cpm.start_date,
        cpm.end_date,
        cpm.status AS mapping_status,

        c.cust_id,
        c.customer_name,
        c.phone AS customer_phone,

        pl.plan_id,
        pl.plan_name

      FROM product_qty pq

      LEFT JOIN products p 
        ON pq.product_id = p.product_id

      /* 🔥 IMPORTANT: NO status filter */
      LEFT JOIN customer_prod_map cpm 
        ON pq.prod_qty_id = cpm.prod_qty_id

      LEFT JOIN customer_data c 
        ON cpm.cust_id = c.cust_id

      LEFT JOIN plans pl 
        ON cpm.plan_id = pl.plan_id

      WHERE pq.status = 'undermaintainance'

      ORDER BY pq.prod_qty_id DESC
    `;

    const [rows] = await db.execute(query);

    /* ================= GROUP ================= */
    const deviceMap = {};

    for (const row of rows) {
      const key = row.prod_qty_id;

      if (!deviceMap[key]) {
        deviceMap[key] = {
          prod_qty_id: row.prod_qty_id,
          serial_no: row.serial_no,
          device_status: row.device_status,

          product_id: row.product_id,
          product_name: row.product_name,

          cust_id: row.cust_id,
          customer_name: row.customer_name,
          customer_phone: row.customer_phone,

          plan_id: row.plan_id,
          plan_name: row.plan_name,

          mapping_status: row.mapping_status,
          start_date: row.start_date,
          end_date: row.end_date,
        };
      }
    }

    const result = Object.values(deviceMap);

    return res.json({
      api_status: result.length ? "success" : "not_found",
      message: result.length
        ? "Under maintenance devices fetched"
        : "No devices found",
      data: result,
    });
  } catch (error) {
    console.error("Error fetching maintenance devices:", error);
    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};



export const getDeviceHistory = async (req, res) => {
  try {
    const {
      prod_qty_id,
      cust_id,
      product_id,
      plan_id,
    } = req.query;

    if (!prod_qty_id) {
      return res.json({
        api_status: "failed",
        message: "prod_qty_id is required",
      });
    }

    let query = `
      SELECT 
        dsl.log_id,
        dsl.prod_qty_id,
        dsl.old_status,
        dsl.new_status,
        dsl.action_type,
        dsl.remark,
        dsl.created_at,

        dsl.cust_id,
        dsl.product_id,
        dsl.plan_id,

        c.customer_name,
        c.phone,

        p.product_name,

        pl.plan_name,

        u.name AS changed_by_name   -- 🔥 USER NAME

      FROM device_status_logs dsl

      LEFT JOIN customer_data c 
        ON dsl.cust_id = c.cust_id

      LEFT JOIN products p 
        ON dsl.product_id = p.product_id

      LEFT JOIN plans pl 
        ON dsl.plan_id = pl.plan_id

      LEFT JOIN users u
        ON dsl.changed_by = u.users_id   -- 🔥 JOIN USERS

      WHERE dsl.prod_qty_id = ?
    `;

    const params = [prod_qty_id];

    /* ================= OPTIONAL FILTERS ================= */

    if (cust_id) {
      query += ` AND dsl.cust_id = ?`;
      params.push(cust_id);
    }

    if (product_id) {
      query += ` AND dsl.product_id = ?`;
      params.push(product_id);
    }

    if (plan_id) {
      query += ` AND dsl.plan_id = ?`;
      params.push(plan_id);
    }

    /* ================= SORT ================= */
    query += ` ORDER BY dsl.created_at DESC`;

    const [rows] = await db.execute(query, params);

    return res.json({
      api_status: rows.length ? "success" : "not_found",
      message: rows.length
        ? "History fetched successfully"
        : "No history found",
      data: rows,
    });

  } catch (error) {
    console.error("History Error:", error);

    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};



export const getReturnDeviceManagementList2 = async (req, res) => {
  try {
    const query = `
      SELECT 
        dr.repair_id,
        dr.status AS repair_status,
        dr.issue_remark,
        dr.repair_remark,
        dr.sent_at,
        dr.completed_at,

        pq.prod_qty_id,
        pq.serial_no,
        pq.status AS device_status,

        p.product_id,
        p.product_name,

        cpm.cust_prod_map_id,
        cpm.start_date,
        cpm.end_date,

        c.cust_id,
        c.customer_name,
        c.phone AS customer_phone,

        pl.plan_id,
        pl.plan_name,
        pl.validity_days,
        pl.amount,

        csm.cust_sim_id,
        csm.sim_number,
        csm.status AS sim_status

      FROM device_repair dr

      INNER JOIN product_qty pq 
        ON dr.prod_qty_id = pq.prod_qty_id

      LEFT JOIN products p 
        ON dr.product_id = p.product_id

      LEFT JOIN customer_prod_map cpm 
        ON dr.prod_qty_id = cpm.prod_qty_id

      LEFT JOIN customer_data c 
        ON dr.cust_id = c.cust_id

      LEFT JOIN plans pl 
        ON dr.plan_id = pl.plan_id

      LEFT JOIN customer_sim_map csm
        ON dr.prod_qty_id = csm.prod_qty_id
ORDER BY dr.sent_at DESC
    `;

    const [rows] = await db.execute(query);

    /* ================= GROUP BY DEVICE + REPAIR ================= */
    const deviceMap = {};

    for (const row of rows) {
      // 🔥 important: use repair_id to avoid merging multiple repairs
      const key = row.repair_id;

      if (!deviceMap[key]) {
        deviceMap[key] = {
          repair_id: row.repair_id,
          repair_status: row.repair_status,
          issue_remark: row.issue_remark,
          repair_remark: row.repair_remark,
          sent_at: row.sent_at,
          completed_at: row.completed_at,

          prod_qty_id: row.prod_qty_id,
          serial_no: row.serial_no,
          device_status: row.device_status,

          product_id: row.product_id,
          product_name: row.product_name,

          cust_prod_map_id: row.cust_prod_map_id,
          start_date: row.start_date,
          end_date: row.end_date,

          cust_id: row.cust_id,
          customer_name: row.customer_name,
          customer_phone: row.customer_phone,

          plan_id: row.plan_id,
          plan_name: row.plan_name,
          validity_days: row.validity_days,
          amount: row.amount,

          sims: [],
        };
      }

      if (row.cust_sim_id) {
        deviceMap[key].sims.push({
          cust_sim_id: row.cust_sim_id,
          sim_number: row.sim_number,
          sim_status: row.sim_status,
        });
      }
    }

    const result = Object.values(deviceMap);

    return res.json({
      api_status: result.length ? "success" : "not_found",
      message: result.length
        ? "All repair records fetched successfully"
        : "No repair records found",
      data: result,
    });

  } catch (error) {
    console.error("Error fetching repair devices:", error);

    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};
export const getReturnDeviceManagementList = async (req, res) => {
  try {
    const query = `
      SELECT 
        dr.repair_id,
        dr.status AS repair_status,
        dr.issue_remark,
        dr.repair_remark,
        dr.sent_at,
        dr.completed_at,

        pq.prod_qty_id,
        pq.serial_no,
        pq.status AS device_status,

        p.product_id,
        p.product_name,

        cpm.cust_prod_map_id,
        cpm.start_date,
        cpm.end_date,

        c.cust_id,
        c.customer_name,
        c.phone AS customer_phone,

        pl.plan_id,
        pl.plan_name,
        pl.validity_days,
        pl.amount,

        csm.cust_sim_id,
        csm.sim_number,
        csm.status AS sim_status

      FROM device_repair dr

      INNER JOIN product_qty pq 
        ON dr.prod_qty_id = pq.prod_qty_id

      LEFT JOIN products p 
        ON dr.product_id = p.product_id

      LEFT JOIN customer_prod_map cpm 
        ON dr.prod_qty_id = cpm.prod_qty_id

      LEFT JOIN customer_data c 
        ON dr.cust_id = c.cust_id

      LEFT JOIN plans pl 
        ON dr.plan_id = pl.plan_id

      LEFT JOIN customer_sim_map csm
        ON dr.prod_qty_id = csm.prod_qty_id

      ORDER BY dr.sent_at DESC, dr.repair_id DESC
    `;

    const [rows] = await db.execute(query);

    /* ================= GROUPING ================= */
    const map = new Map();
    const result = [];

    for (const row of rows) {
      const key = row.repair_id;

      if (!map.has(key)) {
        const obj = {
          repair_id: row.repair_id,
          repair_status: row.repair_status,
          issue_remark: row.issue_remark,
          repair_remark: row.repair_remark,
          sent_at: row.sent_at,
          completed_at: row.completed_at,

          prod_qty_id: row.prod_qty_id,
          serial_no: row.serial_no,
          device_status: row.device_status,

          product_id: row.product_id,
          product_name: row.product_name,

          cust_prod_map_id: row.cust_prod_map_id,
          start_date: row.start_date,
          end_date: row.end_date,

          cust_id: row.cust_id,
          customer_name: row.customer_name,
          customer_phone: row.customer_phone,

          plan_id: row.plan_id,
          plan_name: row.plan_name,
          validity_days: row.validity_days,
          amount: row.amount,

          sims: [],
        };

        map.set(key, obj);
        result.push(obj); // ✅ preserves SQL order
      }

      /* ================= SIM AGGREGATION ================= */
      if (row.cust_sim_id) {
        map.get(key).sims.push({
          cust_sim_id: row.cust_sim_id,
          sim_number: row.sim_number,
          sim_status: row.sim_status,
        });
      }
    }

    /* ================= FINAL SAFETY SORT ================= */
    result.sort(
      (a, b) => new Date(b.sent_at) - new Date(a.sent_at)
    );

    return res.json({
      api_status: result.length ? "success" : "not_found",
      message: result.length
        ? "All repair records fetched successfully"
        : "No repair records found",
      data: result,
    });

  } catch (error) {
    console.error("Error fetching repair devices:", error);

    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};



export const deviceRepairAction = async (req, res) => {
  let connection;

  try {
    const user = req.user;
    if (!user) {
      return res.json({ api_status: "failed", message: "Unauthorized" });
    }

    const { userId } = user;

    const {
      prod_qty_id,
      cust_id,
      product_id,
      plan_id,
      action_type,
      remark,
    } = req.body;

    if (!prod_qty_id || !action_type) {
      return res.json({
        api_status: "failed",
        message: "Missing required fields",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ================= GET CURRENT DEVICE STATUS ================= */
    const [deviceData] = await connection.execute(
      `SELECT status FROM product_qty WHERE prod_qty_id = ?`,
      [prod_qty_id]
    );

    if (!deviceData.length) {
      await connection.rollback();
      return res.json({
        api_status: "not_found",
        message: "Device not found",
      });
    }

    const old_status = deviceData[0].status;

    /* ================= FIND ACTIVE REPAIR ================= */
    const [repairRows] = await connection.execute(
      `SELECT repair_id 
       FROM device_repair 
       WHERE prod_qty_id = ?
         AND status IN ('pending','in_progress')
       ORDER BY repair_id DESC
       LIMIT 1`,
      [prod_qty_id]
    );

    if (!repairRows.length) {
      await connection.rollback();
      return res.json({
        api_status: "failed",
        message: "No active repair found",
      });
    }

    const repair_id = repairRows[0].repair_id;

    /* ================= DECIDE STATUS ================= */
    let newDeviceStatus = null;
    let repairStatus = null;

    if (action_type === "return_to_customer") {
      newDeviceStatus = "active";
      repairStatus = "returned_customer";

      /* update mapping */
      await connection.execute(
        `UPDATE customer_prod_map 
         SET status = 'active' 
         WHERE prod_qty_id = ?
           AND cust_id = ?
           AND product_id = ?`,
        [prod_qty_id, cust_id, product_id]
      );
    }

    if (action_type === "return_to_stock") {
      newDeviceStatus = "na";
      repairStatus = "returned_stock";
    }

    if (action_type === "damaged") {
      newDeviceStatus = "inactive";
      repairStatus = "damaged";
    }

    /* ================= UPDATE PRODUCT_QTY ================= */
    await connection.execute(
      `UPDATE product_qty 
       SET status = ? 
       WHERE prod_qty_id = ?`,
      [newDeviceStatus, prod_qty_id]
    );

    /* ================= UPDATE DEVICE REPAIR ================= */
    await connection.execute(
      `UPDATE device_repair 
       SET 
         status = ?, 
         repair_remark = ?, 
         completed_at = NOW(), 
         updated_by = ?
       WHERE repair_id = ?`,
      [repairStatus, remark || null, userId, repair_id]
    );

    /* ================= INSERT LOG ================= */
    await connection.execute(
      `INSERT INTO device_status_logs 
       (prod_qty_id, cust_id, product_id, plan_id, old_status, new_status, action_type, remark, changed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        prod_qty_id,
        cust_id || null,
        product_id || null,
        plan_id || null,
        old_status,
        newDeviceStatus,
        action_type,
        remark || null,
        userId,
      ]
    );

    await connection.commit();
    connection.release();

    return res.json({
      api_status: "success",
      message: "Repair action completed successfully",
    });

  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    console.error("Repair Action Error:", error);

    return res.json({
      api_status: "failed",
      message: "Internal server error",
    });
  }
};