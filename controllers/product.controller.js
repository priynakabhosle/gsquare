import db from './../database/db.js';

// export const createProductController = async (req, res) => {
//   let connection;

//   try {
//     const user = req.user;

//     if (!user) {
//       return res.json({
//         api_status: "failed",
//         message: "Unauthorized",
//       });
//     }

//     const { product_name, description } = req.body;

//     /* ================= VALIDATION ================= */

//     if (!product_name) {
//       return res.json({
//         api_status: "failed",
//         message: "Product name is required",
//       });
//     }

//     connection = await db.getConnection();

//     const [result] = await connection.execute(
//       `INSERT INTO products (product_name, description)
//        VALUES (?, ?)`,
//       [product_name, description || null]
//     );

//     connection.release();

//     return res.json({
//       api_status: "success",
//       message: "Product created successfully",
//       data: { product_id: result.insertId },
//     });
//   } catch (error) {
//     if (connection) connection.release();

//     return res.json({
//       api_status: "failed",
//       message: "Something went wrong",
//     });
//   }
// };

// export const getProductsController = async (req, res) => {
//   try {
//     const [rows] = await db.execute(
//       `SELECT * FROM products ORDER BY product_id DESC`
//     );

//     return res.json({
//       api_status: "success",
//       data: rows,
//     });
//   } catch (error) {
//     return res.json({
//       api_status: "failed",
//       message: "Failed to fetch products",
//     });
//   }
// };

export const toggleProductStatusController = async (req, res) => {
  try {
    const { product_id } = req.params;

    const [product] = await db.execute(
      `SELECT status FROM products WHERE product_id = ?`,
      [product_id],
    );

    if (!product.length) {
      return res.json({
        api_status: 'not_found',
        message: 'Product not found',
      });
    }

    const newStatus = product[0].status === 'active' ? 'inactive' : 'active';

    await db.execute(`UPDATE products SET status = ? WHERE product_id = ?`, [
      newStatus,
      product_id,
    ]);

    return res.json({
      api_status: 'success',
      message: 'Status updated',
    });
  } catch {
    return res.json({
      api_status: 'failed',
      message: 'Failed to update status',
    });
  }
};

export const updateProductController = async (req, res) => {
  let connection;

  try {
    const { product_id } = req.params;
    const { category_id, type_id, product_name, description } = req.body;

    /* ================= VALIDATION ================= */
    if (!category_id || !type_id || !product_name) {
      return res.json({
        api_status: 'failed',
        message: 'All required fields must be filled',
      });
    }

    connection = await db.getConnection();

    /* ================= DUPLICATE CHECK ================= */
    const [existing] = await connection.execute(
      `SELECT * FROM product 
       WHERE product_name = ? 
       AND category_id = ? 
       AND type_id = ? 
       AND product_id != ?`,
      [product_name, category_id, type_id, product_id],
    );

    if (existing.length > 0) {
      connection.release();
      return res.json({
        api_status: 'failed',
        message: 'Product already exists in this category & type',
      });
    }

    /* ================= UPDATE ================= */
    await connection.execute(
      `UPDATE product 
       SET category_id = ?, type_id = ?, product_name = ?, description = ?
       WHERE product_id = ?`,
      [category_id, type_id, product_name, description || null, product_id],
    );

    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Product updated successfully',
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Update failed',
    });
  }
};

export const addProductQtyController = async (req, res) => {
  let connection;

  try {
    const user = req.user;
    if (!user) {
      return res.json({
        api_status: 'failed',
        message: 'Unauthorized',
      });
    }

    const { product_id, serials } = req.body;

    if (!product_id || !serials || !serials.length) {
      return res.json({
        api_status: 'failed',
        message: 'Invalid data',
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ================= PRE-CHECK (BEST PRACTICE) ================= */

    const serialNumbers = serials.map((s) => s.serial_no);

    const [existing] = await connection.execute(
      `SELECT serial_no FROM product_qty 
       WHERE serial_no IN (${serialNumbers.map(() => '?').join(',')})`,
      serialNumbers,
    );

    if (existing.length) {
      const duplicates = existing.map((e) => e.serial_no);

      return res.json({
        api_status: 'failed',
        message: `Duplicate serial(s): ${duplicates.join(', ')}`,
      });
    }

    /* ================= INSERT ================= */

    for (const s of serials) {
      await connection.execute(
        `INSERT INTO product_qty 
        (serial_no, product_id, created_by)
        VALUES (?, ?, ?)`,
        [s.serial_no, product_id, user.userId],
      );
    }

    await connection.commit();
    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Product quantity added successfully',
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    /* ================= MYSQL DUPLICATE ERROR ================= */

    if (error.code === 'ER_DUP_ENTRY') {
      return res.json({
        api_status: 'failed',
        message: 'Duplicate serial number detected',
      });
    }

    console.error(error);

    return res.json({
      api_status: 'failed',
      message: 'Transaction failed',
    });
  }
};

export const getProductQtyByProductIdController = async (req, res) => {
  try {
    const { product_id } = req.params;

    if (!product_id) {
      return res.json({
        api_status: 'failed',
        message: 'Product ID is required',
      });
    }

    const [rows] = await db.execute(
      `SELECT 
        pq.prod_qty_id,
        pq.serial_no,
        pq.status,
        pq.created_at,
        pq.updated_at,
        p.product_name
      FROM product_qty pq
      JOIN products p ON p.product_id = pq.product_id
      WHERE pq.product_id = ?
      ORDER BY pq.prod_qty_id DESC`,
      [product_id],
    );

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    console.error(error);

    return res.json({
      api_status: 'failed',
      message: 'Failed to fetch product quantities',
    });
  }
};

export const getProductsWithDeviceCounts = async (req, res) => {
  try {
    const query = `
      SELECT 
        p.product_id,
        p.product_name,
        p.description,
        p.status AS product_status,

        -- 🔥 STATUS COUNTS
        COUNT(pq.prod_qty_id) AS total_devices,

        SUM(pq.status = 'na') AS na_count,
        SUM(pq.status = 'active') AS active_count,
        SUM(pq.status = 'undermaintainance') AS under_maintainance_count,
        SUM(pq.status = 'inactive') AS inactive_count

      FROM products p

      LEFT JOIN product_qty pq 
        ON p.product_id = pq.product_id

      GROUP BY p.product_id

      ORDER BY p.product_id DESC
    `;

    const [rows] = await db.execute(query);

    if (!rows || rows.length === 0) {
      return res.json({
        api_status: 'not_found',
        message: 'No products found',
        data: [],
      });
    }

    return res.json({
      api_status: 'success',
      message: 'Products fetched successfully',
      data: rows,
    });
  } catch (error) {
    console.error('Error fetching product counts:', error);
    return res.json({
      api_status: 'failed',
      message: 'Internal server error',
    });
  }
};

export const getDevicesByProductAndType = async (req, res) => {
  try {
    const { product_id, type } = req.query;

    /* ================= VALIDATION ================= */
    if (!product_id || !type) {
      return res.json({
        api_status: 'failed',
        message: 'product_id and type are required',
      });
    }

    /* ================= QUERY ================= */
    const query = `
      SELECT 
        pq.prod_qty_id,
        pq.serial_no,
        pq.status,

        p.product_name,

        cpm.start_date,
        cpm.end_date,

        c.customer_name,
        c.phone

      FROM product_qty pq

      LEFT JOIN products p 
        ON pq.product_id = p.product_id

      LEFT JOIN customer_prod_map cpm 
        ON pq.prod_qty_id = cpm.prod_qty_id
        AND cpm.status = 'active'

      LEFT JOIN customer_data c 
        ON cpm.cust_id = c.cust_id

      WHERE 
        pq.product_id = ?
        AND pq.status = ?

      ORDER BY pq.prod_qty_id DESC
    `;

    const [rows] = await db.execute(query, [product_id, type]);

    if (!rows.length) {
      return res.json({
        api_status: 'not_found',
        message: 'No devices found',
        data: [],
      });
    }

    return res.json({
      api_status: 'success',
      message: 'Devices fetched successfully',
      data: rows,
    });
  } catch (error) {
    console.error('Error fetching device list:', error);
    return res.json({
      api_status: 'failed',
      message: 'Internal server error',
    });
  }
};

//type
export const createProductTypeController = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: 'failed',
        message: 'Unauthorized',
      });
    }

    const { type_name } = req.body;

    /* ================= VALIDATION ================= */
    if (!type_name) {
      return res.json({
        api_status: 'failed',
        message: 'Type name is required',
      });
    }

    connection = await db.getConnection();

    /* CHECK DUPLICATE */
    const [exist] = await connection.execute(
      `SELECT type_id FROM product_types WHERE type_name = ?`,
      [type_name],
    );

    if (exist.length > 0) {
      connection.release();
      return res.json({
        api_status: 'failed',
        message: 'Product type already exists',
      });
    }

    /* INSERT */
    const [result] = await connection.execute(
      `INSERT INTO product_types (type_name)
       VALUES (?)`,
      [type_name],
    );

    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Product type created successfully',
      data: { type_id: result.insertId },
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

export const getProductTypesController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.execute(
      `SELECT type_id, type_name, created_at
       FROM product_types
       ORDER BY type_id DESC`,
    );

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

export const createCategoryController = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: 'failed',
        message: 'Unauthorized',
      });
    }

    const { category_name } = req.body;

    /* ================= VALIDATION ================= */
    if (!category_name) {
      return res.json({
        api_status: 'failed',
        message: 'Category name is required',
      });
    }

    connection = await db.getConnection();

    /* DUPLICATE CHECK */
    const [existing] = await connection.execute(
      `SELECT * FROM categories WHERE category_name = ?`,
      [category_name],
    );

    if (existing.length > 0) {
      connection.release();
      return res.json({
        api_status: 'failed',
        message: 'Category already exists',
      });
    }

    const [result] = await connection.execute(
      `INSERT INTO categories (category_name)
       VALUES (?)`,
      [category_name],
    );

    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Category created successfully',
      data: { category_id: result.insertId },
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

export const getCategoriesController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.execute(
      `SELECT category_id, category_name, created_at
       FROM categories
       ORDER BY category_id DESC`,
    );

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

// export const createProductController = async (req, res) => {
//   let connection;

//   try {
//     const user = req.user;

//     if (!user) {
//       return res.json({
//         api_status: "failed",
//         message: "Unauthorized",
//       });
//     }

//     const { category_id, type_id, product_name, description } = req.body;

//     /* ================= VALIDATION ================= */
//     if (!category_id || !type_id || !product_name) {
//       return res.json({
//         api_status: "failed",
//         message: "All required fields must be filled",
//       });
//     }

//     connection = await db.getConnection();

//     /* DUPLICATE CHECK (now includes type_id) */
//     const [existing] = await connection.execute(
//       `SELECT * FROM product
//        WHERE product_name = ? AND category_id = ? AND type_id = ?`,
//       [product_name, category_id, type_id]
//     );

//     if (existing.length > 0) {
//       connection.release();
//       return res.json({
//         api_status: "failed",
//         message: "Product already exists in this category & type",
//       });
//     }

//     const [result] = await connection.execute(
//       `INSERT INTO product (category_id, type_id, product_name, description)
//        VALUES (?, ?, ?, ?)`,
//       [category_id, type_id, product_name, description || null]
//     );

//     connection.release();

//     return res.json({
//       api_status: "success",
//       message: "Product created successfully",
//       data: { product_id: result.insertId },
//     });
//   } catch (error) {
//     if (connection) connection.release();

//     return res.json({
//       api_status: "failed",
//       message: "Something went wrong",
//     });
//   }
// };

export const createProductController = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: 'failed',
        message: 'Unauthorized',
      });
    }

    const {
      category_id,
      type_id,
      product_name,
      description,
      vendor_id, // ✅ NEW
    } = req.body;

    if (!category_id || !type_id || !product_name) {
      return res.json({
        api_status: 'failed',
        message: 'All required fields must be filled',
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ✅ DUPLICATE CHECK */
    const [existing] = await connection.execute(
      `SELECT * FROM product 
       WHERE product_name = ? AND category_id = ? AND type_id = ?`,
      [product_name, category_id, type_id],
    );

    if (existing.length > 0) {
      await connection.rollback();
      connection.release();

      return res.json({
        api_status: 'failed',
        message: 'Product already exists in this category & type',
      });
    }

    /* ✅ INSERT PRODUCT */
    const [result] = await connection.execute(
      `INSERT INTO product (category_id, type_id, product_name, description)
       VALUES (?, ?, ?, ?)`,
      [category_id, type_id, product_name, description || null],
    );

    const product_id = result.insertId;

    /* ✅ OPTIONAL VENDOR MAPPING */
    if (vendor_id) {
      await connection.execute(
        `INSERT INTO vendor_product_mapping (vendor_id, product_id)
         VALUES (?, ?)`,
        [vendor_id, product_id],
      );
    }

    await connection.commit();
    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Product created successfully',
      data: { product_id },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }

    return res.json({
      api_status: 'failed',
      message: error.message,
    });
  }
};

export const getProductsController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.execute(`
      SELECT 
        p.product_id,
        p.product_name,
        p.description,
        p.created_at,
        p.type_id,
        c.category_name,
        c.category_id,
        t.type_name
      FROM product p
      JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN product_types t ON p.type_id = t.type_id
      ORDER BY p.product_id DESC
    `);

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

export const createVendorController = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({
        api_status: 'failed',
        message: 'Unauthorized',
      });
    }

    const { vendor_name, contact_no, email, address } = req.body;

    /* ================= VALIDATION ================= */
    if (!vendor_name) {
      return res.json({
        api_status: 'failed',
        message: 'Vendor name is required',
      });
    }

    connection = await db.getConnection();

    /* DUPLICATE CHECK */
    const [existing] = await connection.execute(
      `SELECT * FROM vendors WHERE vendor_name = ?`,
      [vendor_name],
    );

    if (existing.length > 0) {
      connection.release();
      return res.json({
        api_status: 'failed',
        message: 'Vendor already exists',
      });
    }

    const [result] = await connection.execute(
      `INSERT INTO vendors (vendor_name, contact_no, email, address)
       VALUES (?, ?, ?, ?)`,
      [vendor_name, contact_no || null, email || null, address || null],
    );

    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Vendor created successfully',
      data: { vendor_id: result.insertId },
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

export const getVendorsController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.execute(
      `SELECT vendor_id, vendor_name, contact_no, email, address, created_at
       FROM vendors
       ORDER BY vendor_id DESC`,
    );

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

// export const createInwardController = async (req, res) => {
//   let connection;

//   try {
//     const user = req.user;

//     if (!user || !user.userId) {
//       return res.json({
//         api_status: 'failed',
//         message: 'Unauthorized',
//       });
//     }

//     let {
//       vendor_id,
//       inward_date,
//       invoice_no,
//       mode,
//       ownership,
//       items,
//     } = req.body;

//     if (!items || items.length === 0) {
//       return res.json({
//         api_status: 'failed',
//         message: 'Items are required',
//       });
//     }

//     connection = await db.getConnection();
//     await connection.beginTransaction();

//     vendor_id = Number(vendor_id) || null;
//     inward_date = inward_date || new Date();
//     invoice_no = invoice_no || null;
//     mode = mode || 'single';
//     ownership = ownership || 'owned';

//     /* ================= INWARD NO ================= */
//     const today = new Date();
//     const datePart = today.toISOString().slice(0, 10).replace(/-/g, '');

//     const [countResult] = await connection.execute(
//       `SELECT COUNT(*) as count FROM inward WHERE DATE(created_at) = CURDATE()`
//     );

//     const sequence = String(countResult[0].count + 1).padStart(3, '0');
//     const inward_no = `IN-${datePart}-${sequence}`;

//     /* ================= INSERT INWARD ================= */
//     const [inwardResult] = await connection.execute(
//       `INSERT INTO inward
//       (inward_no, vendor_id, inward_date, invoice_no, created_by, mode, ownership)
//       VALUES (?, ?, ?, ?, ?, ?, ?)`,
//       [
//         inward_no,
//         vendor_id,
//         inward_date,
//         invoice_no,
//         user.userId,
//         mode,
//         ownership,
//       ]
//     );

//     const inward_id = inwardResult.insertId;

//     /* ================= PROCESS ITEMS ================= */
//     for (let item of items) {
//       if (!item.product_id || !item.qty) continue;

//       const product_id = Number(item.product_id);
//       const qty = Number(item.qty);

//       // ✅ FIXED FIELD MAPPING
//       const expiry_start = item.expiryStart || null;
//       const expiry_end = item.expiryEnd || null;
//       const expiry_remark = item.expiryRemark || null;

//       const service_start = item.serviceStart || null;
//       const service_end = item.serviceEnd || null;
//       const service_remark = item.service_remark || item.serviceRemark || null;

//       const remark = item.remark || null;

//       const rent_type =
//         ownership === 'rented' ? item.rent_type || null : null;

//       const amount =
//         ownership === 'rented' ? Number(item.amount || 0) : null;

//       /* ================= VALIDATION ================= */
//       if (item.serials && item.serials.length > 0) {
//         if (item.serials.length !== qty) {
//           throw new Error(
//             `Serial count must match quantity for product ${product_id}`
//           );
//         }
//       }

//       /* ================= INSERT inward_items ================= */
//       const [itemResult] = await connection.execute(
//         `INSERT INTO inward_items
//         (inward_id, product_id, qty, expiry_start, expiry_end, expiry_remark, service_start, service_end, service_remark, remark, rent_type, amount, created_by)
//         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
//         [
//           inward_id,
//           product_id,
//           qty,
//           expiry_start,
//           expiry_end,
//           expiry_remark,
//           service_start,
//           service_end,
//           service_remark,
//           remark,
//           rent_type,
//           amount,
//           user.userId,
//         ]
//       );

//       const inward_item_id = itemResult.insertId;

//       /* ================= SERIAL HANDLING ================= */
//       if (item.serials && item.serials.length > 0) {
//         for (let s of item.serials) {
//           const serial = s.serial_no?.trim();

//           if (!serial) continue;

//           /* DUPLICATE CHECK */
//           const [existing] = await connection.execute(
//             `SELECT serial_id FROM product_serials WHERE serial_no = ?`,
//             [serial]
//           );

//           if (existing.length > 0) {
//             throw new Error(`Serial already exists: ${serial}`);
//           }

//           /* INSERT inward_item_serials */
//           await connection.execute(
//             `INSERT INTO inward_item_serials (inward_item_id, serial_no)
//              VALUES (?, ?)`,
//             [inward_item_id, serial]
//           );

//           /* INSERT product_serials */
//           const [psRes] = await connection.execute(
//             `INSERT INTO product_serials
//             (product_id, inward_item_id, serial_no, current_status)
//             VALUES (?, ?, ?, 'IN_STOCK')`,
//             [product_id, inward_item_id, serial]
//           );

//           const serial_id = psRes.insertId;

//           /* INSERT serial_transactions */
//           await connection.execute(
//             `INSERT INTO serial_transactions
//             (serial_id, transaction_type, ref_id, from_status, to_status, remark, created_by)
//             VALUES (?, 'IN', ?, NULL, 'IN_STOCK', ?, ?)`,
//             [serial_id, inward_id, remark, user.userId]
//           );
//         }
//       }

//       /* ================= STOCK ================= */
//       const [stockRows] = await connection.execute(
//         `SELECT COALESCE(SUM(qty_in - qty_out),0) as balance
//          FROM stock WHERE product_id = ?`,
//         [product_id]
//       );

//       const newBalance = stockRows[0].balance + qty;

//       await connection.execute(
//         `INSERT INTO stock
//         (product_id, transaction_type, ref_id, qty_in, qty_out, balance_qty, remarks, created_by)
//         VALUES (?, 'IN', ?, ?, 0, ?, ?, ?)`,
//         [
//           product_id,
//           inward_id,
//           qty,
//           newBalance,
//           remark,
//           user.userId,
//         ]
//       );
//     }

//     await connection.commit();
//     connection.release();

//     return res.json({
//       api_status: 'success',
//       message: 'Inward created successfully',
//       data: { inward_id, inward_no },
//     });

//   } catch (error) {
//     console.error('❌ ERROR:', error);

//     if (connection) {
//       await connection.rollback();
//       connection.release();
//     }

//     return res.json({
//       api_status: 'failed',
//       message: error.message,
//     });
//   }
// };

export const createInwardController = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user || !user.userId) {
      return res.json({
        api_status: 'failed',
        message: 'Unauthorized',
      });
    }

    let { vendor_id, inward_date, invoice_no, mode, ownership, items } =
      req.body;

    if (!items || items.length === 0) {
      return res.json({
        api_status: 'failed',
        message: 'Items are required',
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    vendor_id = Number(vendor_id) || null;
    inward_date = inward_date || new Date();
    invoice_no = invoice_no || null;
    mode = mode || 'single';
    ownership = ownership || 'owned';

    /* ================= INWARD NO ================= */
    const today = new Date();
    const datePart = today.toISOString().slice(0, 10).replace(/-/g, '');

    const [countResult] = await connection.execute(
      `SELECT COUNT(*) as count FROM inward WHERE DATE(created_at) = CURDATE()`,
    );

    const sequence = String(countResult[0].count + 1).padStart(3, '0');
    const inward_no = `IN-${datePart}-${sequence}`;

    /* ================= INSERT INWARD ================= */
    const [inwardResult] = await connection.execute(
      `INSERT INTO inward 
      (inward_no, vendor_id, inward_date, invoice_no, created_by, mode, ownership)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        inward_no,
        vendor_id,
        inward_date,
        invoice_no,
        user.userId,
        mode,
        ownership,
      ],
    );

    const inward_id = inwardResult.insertId;

    /* ================= PROCESS ITEMS ================= */
    for (let item of items) {
      if (!item.product_id || !item.qty) continue;

      const product_id = Number(item.product_id);
      const qty = Number(item.qty);

      /* ===== FIELD MAPPING ===== */
      const expiry_start = item.expiryStart || null;
      const expiry_end = item.expiryEnd || null;
      const expiry_remark = item.expiryRemark || null;

      const service_start = item.serviceStart || null;
      const service_end = item.serviceEnd || null;
      const service_remark = item.service_remark || item.serviceRemark || null;

      const remark = item.remark || null;

      const rent_type = ownership === 'rented' ? item.rent_type || null : null;

      const amount = ownership === 'rented' ? Number(item.amount || 0) : null;

      /* ===== VALIDATION ===== */
      if (item.serials && item.serials.length > 0) {
        if (item.serials.length !== qty) {
          throw new Error(
            `Serial count must match quantity for product ${product_id}`,
          );
        }
      }

      /* ================= INSERT inward_items ================= */
      const [itemResult] = await connection.execute(
        `INSERT INTO inward_items 
        (inward_id, product_id, qty, expiry_start, expiry_end, expiry_remark, service_start, service_end, service_remark, remark, rent_type, amount, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          inward_id,
          product_id,
          qty,
          expiry_start,
          expiry_end,
          expiry_remark,
          service_start,
          service_end,
          service_remark,
          remark,
          rent_type,
          amount,
          user.userId,
        ],
      );

      const inward_item_id = itemResult.insertId;

      /* ================= SERIAL HANDLING ================= */
      if (item.serials && item.serials.length > 0) {
        for (let s of item.serials) {
          const serial = s.serial_no?.trim();

          if (!serial) continue;

          /* DUPLICATE CHECK */
          const [existing] = await connection.execute(
            `SELECT serial_id FROM product_serials WHERE serial_no = ?`,
            [serial],
          );

          if (existing.length > 0) {
            throw new Error(`Serial already exists: ${serial}`);
          }

          /* INSERT INTO product_serials ONLY */
          const [psRes] = await connection.execute(
            `INSERT INTO product_serials 
            (product_id, inward_item_id, serial_no, current_status)
            VALUES (?, ?, ?, 'IN_STOCK')`,
            [product_id, inward_item_id, serial],
          );

          const serial_id = psRes.insertId;

          /* INSERT serial_transactions */
          await connection.execute(
            `INSERT INTO serial_transactions
            (serial_id, transaction_type, ref_id, from_status, to_status, remark, created_by)
            VALUES (?, 'IN', ?, NULL, 'IN_STOCK', ?, ?)`,
            [serial_id, inward_id, remark, user.userId],
          );
        }
      }

      /* ================= STOCK ================= */
      const [stockRows] = await connection.execute(
        `SELECT COALESCE(SUM(qty_in - qty_out),0) as balance 
         FROM stock WHERE product_id = ?`,
        [product_id],
      );

      const newBalance = stockRows[0].balance + qty;

      await connection.execute(
        `INSERT INTO stock 
        (product_id, transaction_type, ref_id, qty_in, qty_out, balance_qty, remarks, created_by)
        VALUES (?, 'IN', ?, ?, 0, ?, ?, ?)`,
        [product_id, inward_id, qty, newBalance, remark, user.userId],
      );
    }

    await connection.commit();
    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Inward created successfully',
      data: { inward_id, inward_no },
    });
  } catch (error) {
    console.error('❌ ERROR:', error);

    if (connection) {
      await connection.rollback();
      connection.release();
    }

    return res.json({
      api_status: 'failed',
      message: error.message,
    });
  }
};

export const getInwardController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.execute(`
      SELECT 
        i.inward_id,
        i.inward_date,
        i.invoice_no,
        v.vendor_name
      FROM inward i
      LEFT JOIN vendors v ON i.vendor_id = v.vendor_id
      ORDER BY i.inward_id DESC
    `);

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch {
    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: 'Something went wrong',
    });
  }
};

export const getStockController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.execute(
      `
      SELECT 
        p.product_id,
        p.product_name,
        c.category_name,

        SUM(s.qty_in) AS total_in,
        SUM(s.qty_out) AS total_out,
        (SUM(s.qty_in) - SUM(s.qty_out)) AS current_stock

      FROM stock s
      JOIN product p ON p.product_id = s.product_id
      JOIN categories c ON c.category_id = p.category_id

      GROUP BY p.product_id
      ORDER BY p.product_name ASC
      `,
    );

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    if (connection) connection.release();

    console.error('❌ Stock Fetch Error:', error);

    return res.json({
      api_status: 'failed',
      message: 'Failed to fetch stock',
    });
  }
};

// export const getStockWithSummary = async (req, res) => {
//   let connection;

//   try {
//     connection = await db.getConnection();

//     /* ================= PRODUCT STOCK ================= */
//     const [rows] = await connection.execute(`
//       SELECT
//         p.product_id,
//         p.product_name,
//         c.category_name,

//         COALESCE(SUM(s.qty_in), 0) AS total_in,
//         COALESCE(SUM(s.qty_out), 0) AS total_out,
//         (COALESCE(SUM(s.qty_in), 0) - COALESCE(SUM(s.qty_out), 0)) AS current_stock

//       FROM product p
//       LEFT JOIN categories c ON c.category_id = p.category_id
//       LEFT JOIN stock s ON s.product_id = p.product_id

//       GROUP BY p.product_id
//       ORDER BY p.product_id DESC
//     `);

//     /* ================= OVERALL SUMMARY ================= */
//     const [summary] = await connection.execute(`
//       SELECT
//         COALESCE(SUM(qty_in), 0) AS total_in,
//         COALESCE(SUM(qty_out), 0) AS total_out,
//         (COALESCE(SUM(qty_in), 0) - COALESCE(SUM(qty_out), 0)) AS current_stock
//       FROM stock
//     `);

//     connection.release();

//     return res.json({
//       api_status: 'success',
//       message: 'Stock fetched successfully',
//       data: rows,
//       summary: summary[0], // 👈 IMPORTANT
//     });
//   } catch (error) {
//     if (connection) connection.release();

//     console.error('❌ Stock Error:', error);

//     return res.json({
//       api_status: 'failed',
//       message: 'Failed to fetch stock',
//     });
//   }
// };

export const getStockWithSummary = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    /* ================= PRODUCT STOCK ================= */
    const [rows] = await connection.execute(`
      SELECT 
        p.product_id,
        p.product_name,
        c.category_name,

        COUNT(CASE WHEN ps.current_status = 'IN_STOCK' THEN 1 END) AS current_stock,

        COUNT(CASE WHEN ps.current_status = 'OUT' THEN 1 END) AS total_out,

        COUNT(CASE WHEN ps.current_status = 'REPAIR' THEN 1 END) AS total_repair,

        COUNT(CASE WHEN ps.current_status = 'RETURNED' THEN 1 END) AS total_return,

        COUNT(ps.serial_id) AS total_in

      FROM product p
      LEFT JOIN categories c ON c.category_id = p.category_id
      LEFT JOIN product_serials ps ON ps.product_id = p.product_id

      GROUP BY p.product_id
      ORDER BY p.product_id DESC
    `);

    /* ================= OVERALL SUMMARY ================= */
    const [summary] = await connection.execute(`
      SELECT 
        COUNT(CASE WHEN current_status = 'IN_STOCK' THEN 1 END) AS current_stock,
        COUNT(CASE WHEN current_status = 'OUT' THEN 1 END) AS total_out,
        COUNT(CASE WHEN current_status = 'REPAIR' THEN 1 END) AS total_repair,
        COUNT(CASE WHEN current_status = 'RETURNED' THEN 1 END) AS total_return,
        COUNT(serial_id) AS total_in
      FROM product_serials
    `);

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
      summary: summary[0],
    });
  } catch (error) {
    if (connection) connection.release();

    console.error('❌ Stock Error:', error);

    return res.json({
      api_status: 'failed',
      message: 'Failed to fetch stock',
    });
  }
};

export const getStockDetails = async (req, res) => {
  try {
    const product_id = Number(req.params.product_id);
    const type = req.query.type;

    if (!product_id) {
      return res.json({
        api_status: 'failed',
        message: 'product_id is required',
      });
    }
let condition = '';

if (type === 'in') {
  condition = "AND st.transaction_type = 'IN'";
} 
else if (type === 'out') {
  condition = "AND st.transaction_type = 'OUT'";
} 
else if (type === 'repair') {
  condition = "AND st.transaction_type = 'REPAIR'";
} 
else if (type === 'return') {
  condition = "AND st.transaction_type = 'RETURN'";
} 
else if (type === 'stock') {
  // 🔥 FIX: only available items
  condition = "AND ps.current_status = 'IN_STOCK'";
}
    // stock = all → no condition

    const query = `
  SELECT 
    st.transaction_type,
    st.created_at,
    st.remark,

    i.inward_no,
    v.vendor_name,

    ps.serial_no,
    ps.current_status,

    /* ✅ EXPIRY DETAILS */
    ii.expiry_start,
    ii.expiry_end,
    ii.expiry_remark,

    /* ✅ SERVICE DETAILS */
    ii.service_start,
    ii.service_end,
    ii.service_remark,

    /* OPTIONAL EXTRA */
    ii.rent_type,
    ii.amount

  FROM serial_transactions st

  INNER JOIN product_serials ps 
    ON ps.serial_id = st.serial_id

  /* ✅ IMPORTANT JOIN */
  LEFT JOIN inward_items ii 
    ON ps.inward_item_id = ii.inward_item_id

  LEFT JOIN inward i 
    ON ii.inward_id = i.inward_id

  LEFT JOIN vendors v 
    ON i.vendor_id = v.vendor_id

  WHERE ps.product_id = ?
  ${condition}

  ORDER BY st.created_at DESC
`;

    const [rows] = await db.execute(query, [product_id]);

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    console.error('❌ ERROR:', error);
    return res.json({
      api_status: 'failed',
      message: 'Error fetching stock details',
    });
  }
};

export const getProductsByCategory = async (req, res) => {
  let connection;

  try {
    const { category_id } = req.params;

    if (!category_id) {
      return res.json({
        api_status: 'failed',
        message: 'category_id required',
      });
    }

    connection = await db.getConnection();

    const [rows] = await connection.execute(
      `
      SELECT 
        product_id,
        product_name,
         description,
        category_id
      FROM product
      WHERE category_id = ?
      ORDER BY product_name ASC
      `,
      [Number(category_id)],
    );

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    console.error('PRODUCT ERROR:', error);

    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: error.message,
    });
  }
};

export const getVendorsByProduct = async (req, res) => {
  let connection;

  try {
    const { product_id } = req.params;

    if (!product_id) {
      return res.json({
        api_status: 'failed',
        message: 'product_id required',
      });
    }

    connection = await db.getConnection();

    const [rows] = await connection.execute(
      `
      SELECT DISTINCT 
        v.vendor_id,
        v.vendor_name
      FROM vendors v
      JOIN vendor_product_mapping vpm 
        ON v.vendor_id = vpm.vendor_id
      WHERE vpm.product_id = ?
      ORDER BY v.vendor_name ASC
      `,
      [Number(product_id)],
    );

    connection.release();

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    console.error('VENDOR ERROR:', error);

    if (connection) connection.release();

    return res.json({
      api_status: 'failed',
      message: error.message,
    });
  }
};

export const getAvailableSerials = async (req, res) => {
  try {
    const { product_id } = req.params;

    if (!product_id) {
      return res.json({
        api_status: 'failed',
        message: 'Product ID required',
      });
    }

    const [rows] = await db.execute(
      `SELECT 
          serial_no,
          current_status,
          current_location
       FROM product_serials
       WHERE product_id = ?
       AND current_status = 'IN_STOCK'
       ORDER BY serial_no ASC`,
      [product_id],
    );

    return res.json({
      api_status: 'success',
      data: rows,
    });
  } catch (error) {
    console.error(error);
    return res.json({
      api_status: 'failed',
      message: 'Failed to fetch serials',
    });
  }
};

// export const assignAssets = async (req, res) => {
//   let connection;

//   try {
//     const user = req.user;

//     if (!user) {
//       return res.json({ api_status: 'failed', message: 'Unauthorized' });
//     }

//     let { user_id, items, remarks } = req.body;

//     if (typeof items === 'string') {
//       items = JSON.parse(items);
//     }

//     if (!items || items.length === 0) {
//       return res.json({ api_status: 'failed', message: 'No items selected' });
//     }

//     connection = await db.getConnection();
//     await connection.beginTransaction();

//     let firstAssignId = null; // ✅ IMPORTANT

//     for (let item of items) {
//       /* ================= SERIAL BASED ================= */
//       if (!item.is_non_serial) {
//         for (let serial of item.serials) {
//           const [check] = await connection.execute(
//             `SELECT current_status FROM product_serials WHERE serial_no = ?`,
//             [serial],
//           );

//           if (!check.length || check[0].current_status !== 'IN_STOCK') {
//             throw new Error(`Serial not available: ${serial}`);
//           }

//           const [assignRes] = await connection.execute(
//             `INSERT INTO asset_assignments 
//             (user_id, product_id, serial_no, qty, remarks, created_by)
//             VALUES (?, ?, ?, 1, ?, ?)`,
//             [user_id, item.product_id, serial, remarks, user.userId],
//           );

//           // ✅ store only first assign id
//           if (!firstAssignId) {
//             firstAssignId = assignRes.insertId;
//           }

//           await connection.execute(
//             `UPDATE product_serials 
//              SET current_status = 'OUT'
//              WHERE serial_no = ?`,
//             [serial],
//           );
//         }
//       } else {
//         /* ================= NON SERIAL ================= */

//         const qty = Number(item.qty || 1);

//         const [assignRes] = await connection.execute(
//           `INSERT INTO asset_assignments 
//           (user_id, product_id, qty, remarks, created_by)
//           VALUES (?, ?, ?, ?, ?)`,
//           [user_id, item.product_id, qty, remarks, user.userId],
//         );

//         if (!firstAssignId) {
//           firstAssignId = assignRes.insertId;
//         }

//         await connection.execute(
//           `
//           UPDATE product_stock_summary
//           SET available_qty = available_qty - ?,
//               out_qty = out_qty + ?
//           WHERE product_id = ?
//         `,
//           [qty, qty, item.product_id],
//         );
//       }
//     }

//     /* ================= SAVE DOCUMENTS ONLY ONCE ================= */
//     if (req.files && req.files.length > 0 && firstAssignId) {
//       for (let file of req.files) {
//         await connection.execute(
//           `INSERT INTO asset_documents (assign_id, file_path)
//            VALUES (?, ?)`,
//           [firstAssignId, file.filename],
//         );
//       }
//     }

//     await connection.commit();
//     connection.release();

//     return res.json({
//       api_status: 'success',
//       message: 'Assets assigned successfully',
//     });
//   } catch (error) {
//     console.error('❌ ERROR:', error);

//     if (connection) {
//       await connection.rollback();
//       connection.release();
//     }

//     return res.json({
//       api_status: 'failed',
//       message: error.message,
//     });
//   }
// };


export const assignAssets = async (req, res) => {
  let connection;

  try {
    const user = req.user;

    if (!user) {
      return res.json({ api_status: 'failed', message: 'Unauthorized' });
    }

    let { user_id, items, remarks } = req.body;

    if (typeof items === 'string') {
      items = JSON.parse(items);
    }

    if (!items || items.length === 0) {
      return res.json({ api_status: 'failed', message: 'No items selected' });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    let firstAssignId = null;

    for (let item of items) {

      /* ================= SERIAL BASED ================= */
      if (!item.is_non_serial) {

        for (let serial of item.serials) {

          /* 🔍 GET SERIAL */
          const [serialRow] = await connection.execute(
            `SELECT serial_id, current_status 
             FROM product_serials 
             WHERE serial_no = ?`,
            [serial]
          );

          if (!serialRow.length || serialRow[0].current_status !== 'IN_STOCK') {
            throw new Error(`Serial not available: ${serial}`);
          }

          const serial_id = serialRow[0].serial_id;

          /* 📥 ASSIGN */
          const [assignRes] = await connection.execute(
            `INSERT INTO asset_assignments 
            (user_id, product_id, serial_no, qty, remarks, created_by)
            VALUES (?, ?, ?, 1, ?, ?)`,
            [user_id, item.product_id, serial, remarks, user.userId]
          );

          const assign_id = assignRes.insertId;

          if (!firstAssignId) firstAssignId = assign_id;

          /* 🔄 UPDATE SERIAL STATUS */
          await connection.execute(
            `UPDATE product_serials 
             SET current_status = 'OUT'
             WHERE serial_no = ?`,
            [serial]
          );

          /* 🧾 SERIAL TRANSACTION (VERY IMPORTANT) */
          await connection.execute(
            `INSERT INTO serial_transactions
            (serial_id, transaction_type, ref_id, from_status, to_status, remark, created_by)
            VALUES (?, 'OUT', ?, 'IN_STOCK', 'OUT', ?, ?)`,
            [serial_id, assign_id, remarks, user.userId]
          );

          /* 📦 STOCK UPDATE */
          const [stockRows] = await connection.execute(
            `SELECT COALESCE(SUM(qty_in - qty_out),0) as balance 
             FROM stock WHERE product_id = ?`,
            [item.product_id]
          );

          const newBalance = stockRows[0].balance - 1;

          await connection.execute(
            `INSERT INTO stock 
            (product_id, transaction_type, ref_id, qty_in, qty_out, balance_qty, remarks, created_by)
            VALUES (?, 'OUT', ?, 0, 1, ?, ?, ?)`,
            [item.product_id, assign_id, newBalance, remarks, user.userId]
          );

          /* 📊 PRODUCT MOVEMENT */
          await connection.execute(
            `INSERT INTO product_movements
            (product_id, transaction_type, qty, ref_id, remark, created_by)
            VALUES (?, 'OUT', 1, ?, ?, ?)`,
            [item.product_id, assign_id, remarks, user.userId]
          );
        }

      } else {

        /* ================= NON SERIAL ================= */

        const qty = Number(item.qty || 1);

        const [assignRes] = await connection.execute(
          `INSERT INTO asset_assignments 
          (user_id, product_id, qty, remarks, created_by)
          VALUES (?, ?, ?, ?, ?)`,
          [user_id, item.product_id, qty, remarks, user.userId]
        );

        const assign_id = assignRes.insertId;

        if (!firstAssignId) firstAssignId = assign_id;

        /* 📦 STOCK */
        const [stockRows] = await connection.execute(
          `SELECT COALESCE(SUM(qty_in - qty_out),0) as balance 
           FROM stock WHERE product_id = ?`,
          [item.product_id]
        );

        const newBalance = stockRows[0].balance - qty;

        await connection.execute(
          `INSERT INTO stock 
          (product_id, transaction_type, ref_id, qty_in, qty_out, balance_qty, remarks, created_by)
          VALUES (?, 'OUT', ?, 0, ?, ?, ?, ?)`,
          [item.product_id, assign_id, qty, newBalance, remarks, user.userId]
        );

        /* 📊 PRODUCT MOVEMENT */
        await connection.execute(
          `INSERT INTO product_movements
          (product_id, transaction_type, qty, ref_id, remark, created_by)
          VALUES (?, 'OUT', ?, ?, ?, ?)`,
          [item.product_id, qty, assign_id, remarks, user.userId]
        );
      }
    }

    /* 📎 SAVE DOCUMENTS ONCE */
    if (req.files && req.files.length > 0 && firstAssignId) {
      for (let file of req.files) {
        await connection.execute(
          `INSERT INTO asset_documents (assign_id, file_path)
           VALUES (?, ?)`,
          [firstAssignId, file.filename]
        );
      }
    }

    await connection.commit();
    connection.release();

    return res.json({
      api_status: 'success',
      message: 'Assets assigned successfully',
    });

  } catch (error) {
    console.error("❌ ERROR:", error);

    if (connection) {
      await connection.rollback();
      connection.release();
    }

    return res.json({
      api_status: 'failed',
      message: error.message,
    });
  }
};


export const getAssignedAssets = async (req, res) => {
  try {
    const { user_id } = req.params;

    if (!user_id) {
      return res.json({
        api_status: 'failed',
        message: 'User ID required',
      });
    }

    const [rows] = await db.execute(
      `
      SELECT 
        a.assign_id,
        a.product_id,
        p.product_name,
        a.serial_no,
        a.qty,
        a.status,
        a.assigned_date,
        a.return_date,
        a.remarks
      FROM asset_assignments a
      LEFT JOIN product p ON p.product_id = a.product_id
      WHERE a.user_id = ?
      ORDER BY a.assign_id DESC
      `,
      [user_id],
    );

    /* ================= GET DOCUMENTS ================= */
    const [docs] = await db.execute(
      `
      SELECT assign_id, file_path 
      FROM asset_documents
      `,
    );

    // map documents
    const docMap = {};
    docs.forEach((d) => {
      if (!docMap[d.assign_id]) docMap[d.assign_id] = [];
      docMap[d.assign_id].push(d.file_path);
    });

    const data = rows.map((r) => ({
      ...r,
      documents: docMap[r.assign_id] || [],
    }));

    return res.json({
      api_status: 'success',
      data,
    });
  } catch (error) {
    console.error(error);
    return res.json({
      api_status: 'failed',
      message: 'Failed to fetch assets',
    });
  }
};
