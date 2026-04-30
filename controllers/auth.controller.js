import db from "./../database/db.js"
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";



export const login1 = async (req, res) => {
  try {
    const { username, password } = req.body;

    /* ================= VALIDATION ================= */
    if (!username || !password) {
      return res.status(400).json({
        api_status: "failed",
        message: "Username and password are required",
      });
    }

    /* ================= GET USER ================= */
    const [rows] = await db.query(
      `SELECT 
         u.users_id,
         u.name,
         u.username,
         u.email,
         u.password,
         r.role
       FROM users u
       JOIN userrole r ON r.ur_id = u.role_id
       WHERE u.username = ?
         AND u.status = 'active'`,
      [username]
    );

    if (!rows.length) {
      return res.status(401).json({
        api_status: "not_found",
        message: "Invalid username or password",
      });
    }

    const user = rows[0];

    /* ================= PASSWORD CHECK ================= */
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        api_status: "failed",
        message: "Invalid username or password",
      });
    }

    /* ================= JWT ================= */
    const token = jwt.sign(
      {
        userId: user.users_id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1h", // simple fixed session
      }
    );

    /* ================= RESPONSE ================= */
    return res.json({
      api_status: "success",
      message: "Login successful",
      user: {
        userId: user.users_id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
      },
      token,
    });

  } catch (err) {
    console.error("❌ Login error:", err);
    return res.status(500).json({
      api_status: "failed",
      message: "Server error",
    });
  }
};


// export const login = async (req, res) => {
//   try {
//     const { email, password } = req.body;

//     /* ================= VALIDATION ================= */
//     if (!email || !password) {
//       return res.status(400).json({
//         api_status: "failed",
//         message: "Email and password are required",
//       });
//     }

//     /* ================= GET USER ================= */
//     const [rows] = await db.query(
//       `SELECT 
//          id,
//          name,
//          email,
//          password,
//          type,
//          is_active
//        FROM users
//        WHERE email = ?`,
//       [email]
//     );

//     if (!rows.length) {
//       return res.status(401).json({
//         api_status: "not_found",
//         message: "Invalid email or password",
//       });
//     }

//     const user = rows[0];

//     /* ================= ACTIVE CHECK ================= */
//     if (user.is_active !== 1) {
//       return res.status(403).json({
//         api_status: "failed",
//         message: "User is inactive",
//       });
//     }

//     /* ================= PASSWORD CHECK ================= */
//     const isMatch = await bcrypt.compare(password, user.password);

//     if (!isMatch) {
//       return res.status(401).json({
//         api_status: "failed",
//         message: "Invalid email or password",
//       });
//     }

//     /* ================= JWT ================= */
//     const token = jwt.sign(
//       {
//         userId: user.id,
//         name: user.name,
//         email: user.email,
//         role: user.type, // 🔥 type = role
//       },
//       process.env.JWT_SECRET,
//       {
//         expiresIn: "1h",
//       }
//     );

//     /* ================= RESPONSE ================= */
//     return res.json({
//       api_status: "success",
//       message: "Login successful",
//       user: {
//         userId: user.id,
//         name: user.name,
//         email: user.email,
//         role: user.type,
//       },
//       token,
//     });

//   } catch (err) {
//     console.error("❌ Login error:", err);
//     return res.status(500).json({
//       api_status: "failed",
//       message: "Server error",
//     });
//   }
// };

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    /* ================= VALIDATION ================= */
    if (!email || !password) {
      return res.status(400).json({
        api_status: "failed",
        message: "Email and password are required",
      });
    }

    /* ================= GET USER ================= */
    const [rows] = await db.query(
      `SELECT 
         id,
         name,
         email,
         password,
         type,
         is_active
       FROM users
       WHERE email = ?`,
      [email]
    );

    if (!rows.length) {
      return res.status(401).json({
        api_status: "failed",
        message: "Invalid email or password",
      });
    }

    const user = rows[0];

    /* ================= ACTIVE CHECK ================= */
    if (user.is_active !== 1) {
      return res.status(403).json({
        api_status: "failed",
        message: "User is inactive",
      });
    }

    /* ================= PASSWORD CHECK ================= */
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        api_status: "failed",
        message: "Invalid email or password",
      });
    }

    /* ================= ROLE NORMALIZATION ================= */
    const normalizeRole = (type) => {
      if (type === "admin") return "admin";
      if (type === "itadmin") return "admin"; // optional mapping
      return "user"; // default fallback
    };

    const role = normalizeRole(user.type);

    /* ================= JWT ================= */
    const token = jwt.sign(
      {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1h",
      }
    );

    /* ================= RESPONSE ================= */
    return res.json({
      api_status: "success",
      message: "Login successful",
      token,
      user: {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.type,
      },
    });

  } catch (err) {
    console.error("❌ Login error:", err);
    return res.status(500).json({
      api_status: "failed",
      message: "Server error",
    });
  }
};
export const signup = async (req, res) => {
  const conn = await db.getConnection();

  try {
    /* ================= HELPER ================= */
    const minutesToTime = (minutes) => {
      const hrs = Math.floor(minutes / 60);
      const mins = minutes % 60;
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
        2,
        '0',
      )}:00`;
    };

    const {
      name,
      role_id,
      email,
      username,
      password,
      address,
      mobile,
      wallet_amount,
      services = [],
      login_time,
      logout_time,
      log_session_time,
      latitude,
      longitude,
      allowed_radius,
    } = req.body;

    if (!name || !role_id || !email || !username || !password) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (!Array.isArray(services) || services.length === 0) {
      return res
        .status(400)
        .json({ message: 'At least one service is required' });
    }

    await conn.beginTransaction();

    const [existing] = await conn.query(
      'SELECT users_id FROM users WHERE email = ? OR username = ?',
      [email, username],
    );

    if (existing.length) {
      await conn.rollback();
      return res.status(409).json({ message: 'User already exists' });
    }

 
    const hashedPassword = await bcrypt.hash(password, 10);

    const DEFAULT_SESSION_MINUTES = 15;
    const sessionMinutes =
      log_session_time !== undefined &&
      log_session_time !== null &&
      log_session_time !== ''
        ? parseInt(log_session_time)
        : DEFAULT_SESSION_MINUTES;

    const sessionTime = minutesToTime(sessionMinutes);

   
    let lat = latitude;
    let lng = longitude;

    if (
      typeof latitude === 'string' &&
      latitude.includes(',') &&
      (longitude === undefined || longitude === null || longitude === '')
    ) {
      const parts = latitude.split(',').map((v) => v.trim());
      lat = parts[0];
      lng = parts[1];
    }
    lat = lat !== undefined && lat !== null && lat !== '' ? Number(lat) : null;
    lng = lng !== undefined && lng !== null && lng !== '' ? Number(lng) : null;


    if (
      (lat !== null && Number.isNaN(lat)) ||
      (lng !== null && Number.isNaN(lng))
    ) {
      await conn.rollback();
      return res.status(400).json({
        message: 'Invalid latitude / longitude format',
      });
    }

    if (
      (lat !== null && (lat < -90 || lat > 90)) ||
      (lng !== null && (lng < -180 || lng > 180))
    ) {
      await conn.rollback();
      return res.status(400).json({
        message: 'Invalid latitude or longitude range',
      });
    }

    const [userResult] = await conn.query(
      `INSERT INTO users
       (
         name,
         role_id,
         email,
         contact_number,
         username,
         password,
         address,
         wallet_amount,
         login_time,
         logout_time,
         log_session_time,
         latitude,
         longitude,
         allowed_radius
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        role_id,
        email,
        mobile || null,
        username,
        hashedPassword,
        address || null,
        wallet_amount || 0,
        login_time || null,
        logout_time || null,
        sessionTime,
        lat,
        lng,
        allowed_radius || 300,
      ],
    );

    const users_id = userResult.insertId;

    /* ================= INSERT SERVICES ================= */
    const serviceValues = services.map((s) => [
      users_id,
      s.mas_ser_id,
      s.credits,
      'active',
      null,
    ]);

    await conn.query(
      `INSERT INTO user_services
       (users_id, mas_ser_id, actual_credits, status, updated_by)
       VALUES ?`,
      [serviceValues],
    );

    await conn.commit();

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      users_id,
    });
  } catch (err) {
    await conn.rollback();
    console.error('Signup error:', err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
};


export const changePassword = async (req, res) => {
  try {
    const userId = req.user.userId; // from JWT
    const { newPassword } = req.body;

    if (!newPassword) {
      return res.status(400).json({
        message: 'New password is required',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        message: 'Password must be at least 6 characters',
      });
    }

    // 🔐 Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // 💾 Update password
    const [result] = await db.query(
      'UPDATE users SET password = ? WHERE users_id = ?',
      [hashedPassword, userId],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


export const updateUserController = async (req, res) => {
  try {
    const {
      users_id,
      name,
      username,
      email,
      mobile,
      address,
      login_time,
      logout_time,
      log_session_time,
      latitude,
      longitude,
      new_password,
    } = req.body;

    if (!users_id) {
      return res.status(400).json({
        success: false,
        message: 'User ID required',
      });
    }

    /* ================= LAT / LNG VALIDATION ================= */
    const lat =
      latitude !== undefined && latitude !== null && latitude !== ''
        ? Number(latitude)
        : null;

    const lng =
      longitude !== undefined && longitude !== null && longitude !== ''
        ? Number(longitude)
        : null;

    if (lat === null || lng === null) {
      return res.status(400).json({
        success: false,
        message: 'Latitude and longitude are required',
      });
    }

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({
        success: false,
        message: 'Latitude and longitude must be valid numbers',
      });
    }

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        success: false,
        message: 'Invalid latitude or longitude range',
      });
    }

    /* ================= BASE UPDATE FIELDS ================= */
    let updateFields = `
      name = ?,
      username = ?,
      email = ?,
      contact_number = ?,
      address = ?,
      login_time = ?,
      logout_time = ?,
      log_session_time = ?,
      latitude = ?,
      longitude = ?
    `;

    const values = [
      name,
      username,
      email,
      mobile || null,
      address || null,
      login_time || null,
      logout_time || null,
      log_session_time || null,
      lat, // ✅ validated latitude
      lng, // ✅ validated longitude
    ];

    /* ================= OPTIONAL PASSWORD RESET ================= */
    if (new_password && new_password.trim() !== '') {
      const hashedPassword = await bcrypt.hash(new_password, 10);
      updateFields += `, password = ?`;
      values.push(hashedPassword);
    }

    values.push(users_id);

    const sql = `
      UPDATE users
      SET ${updateFields}
      WHERE users_id = ?
    `;

    await db.query(sql, values);

    return res.json({
      success: true,
      message: 'User updated successfully',
    });
  } catch (error) {
    console.error('❌ Update User Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update user',
    });
  }
};

export const manualLogout = async (req, res) => {
  try {
    // console.log('Decoded user:', req.user);

    const sessionLogId = req.user.sessionLogId;
    const { reason } = req.body;

    const remark = reason || 'Manual logout';

    if (!sessionLogId) {
      return res.status(400).json({ message: 'Session not found' });
    }

    const [result] = await db.query(
      `UPDATE user_session_logs
       SET logout_time = NOW(),
           remark = ?
       WHERE u_log_id = ?
       AND logout_time IS NULL`,
      [remark, sessionLogId],
    );

    // console.log('Update result:', result);

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'Logout failed' });
  }
};


export const getUserSessionLogs = async (req, res) => {
  try {
    const { userId: loggedInUserId, role } = req.user;
    const { userId } = req.params;   // clicked user id
    const { from_date, to_date } = req.query;

    // If normal user → override with their own id
    const targetUserId =
      role.toLowerCase() === "admin"
        ? userId || loggedInUserId
        : loggedInUserId;

    /* ================= DATE FILTER ================= */
    let dateCondition = "";
    let params = [targetUserId];

    if (from_date && to_date) {
      dateCondition = `AND usl.login_time BETWEEN ? AND ?`;
      params.push(`${from_date} 00:00:00`, `${to_date} 23:59:59`);
    } else if (from_date) {
      dateCondition = `AND usl.login_time >= ?`;
      params.push(`${from_date} 00:00:00`);
    } else if (to_date) {
      dateCondition = `AND usl.login_time <= ?`;
      params.push(`${to_date} 23:59:59`);
    }

    const [rows] = await db.query(
      `
      SELECT 
        usl.u_log_id,
        usl.user_id,
        u.name,
        u.username,
        u.email,
        ur.role,
        usl.login_time,
        usl.logout_time,
        usl.latitude,
        usl.longitude,
        usl.login_remark,
        usl.remark,
        usl.created_at
      FROM user_session_logs usl
      JOIN users u ON u.users_id = usl.user_id
      JOIN userrole ur ON ur.ur_id = u.role_id
      WHERE usl.user_id = ?
      ${dateCondition}
      ORDER BY usl.login_time DESC
      `,
      params
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows,
    });
  } catch (err) {
    console.error("Get session logs error:", err);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};



// export const createUserController = async (req, res) => {
//   let connection;

//   try {
//     const {
//       name,
//       email,
//       username,
//       password,
//       contact_number,
//       address,
//     } = req.body;

//     /* ================= VALIDATION ================= */
//     if (!name || !email || !username || !password) {
//       return res.status(400).json({
//         api_status: "failed",
//         message: "Required fields missing",
//       });
//     }

//     connection = await db.getConnection();
//     await connection.beginTransaction();

//     /* ================= CHECK DUPLICATE ================= */
//     const [existing] = await connection.query(
//       `SELECT users_id FROM users WHERE email = ? OR username = ?`,
//       [email, username]
//     );

//     if (existing.length > 0) {
//       await connection.rollback();
//       return res.status(400).json({
//         api_status: "failed",
//         message: "Email or Username already exists",
//       });
//     }

//     /* ================= HASH PASSWORD ================= */
//     const hashedPassword = await bcrypt.hash(password, 10);

//     /* ================= INSERT USER ================= */
//     await connection.query(
//       `INSERT INTO users 
//       (name, role_id, email, username, password, contact_number, address)
//       VALUES (?, ?, ?, ?, ?, ?, ?)`,
//       [
//         name,
//         1, // ✅ AUTO ROLE ID
//         email,
//         username,
//         hashedPassword,
//         contact_number || null,
//         address || null,
//       ]
//     );

//     await connection.commit();

//     return res.status(200).json({
//       api_status: "success",
//       message: "User created successfully",
//     });
//   } catch (error) {
//     if (connection) await connection.rollback();

//     console.error("Create User Error:", error);
//     return res.status(500).json({
//       api_status: "failed",
//       message: "Something went wrong",
//     });
//   } finally {
//     if (connection) connection.release();
//   }
// };


export const createUserController = async (req, res) => {
  let connection;

  try {
    const {
      name,
      email,
      password,
      empid,
      phone,
      address,
      type, // role (admin/user)
    } = req.body;

    /* ================= VALIDATION ================= */
    if (!name || !email || !password || !empid) {
      return res.status(400).json({
        api_status: "failed",
        message: "Name, Email, Password and EmpID are required",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    /* ================= CHECK DUPLICATE ================= */
    const [existing] = await connection.query(
      `SELECT id FROM users WHERE email = ? OR empid = ?`,
      [email, empid]
    );

    if (existing.length > 0) {
      await connection.rollback();
      return res.status(400).json({
        api_status: "failed",
        message: "Email or Employee ID already exists",
      });
    }

    /* ================= HASH PASSWORD ================= */
    const hashedPassword = await bcrypt.hash(password, 10);

    /* ================= INSERT USER ================= */
    await connection.query(
      `INSERT INTO users 
      (name, email, empid, password, phone, type, created_by, is_active, is_invited, is_disable)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        email,
        empid,
        hashedPassword,
        phone || null,
        type || "user",   // ✅ default role
        0,                // created_by
        1,                // is_active
        0,                // is_invited
        0,                // is_disable
      ]
    );

    await connection.commit();

    return res.status(200).json({
      api_status: "success",
      message: "User created successfully",
    });

  } catch (error) {
    if (connection) await connection.rollback();

    console.error("Create User Error:", error);
    return res.status(500).json({
      api_status: "failed",
      message: "Something went wrong",
    });
  } finally {
    if (connection) connection.release();
  }
};


// export const getAllUsersController = async (req, res) => {
//   let connection;

//   try {
//     connection = await db.getConnection();

//     const [users] = await connection.query(`
//       SELECT 
//         users_id,
//         name,
//         email,
//         username,
//         contact_number,
//         address,
//         status,
//         created_at,
//         updated_at
//       FROM users
//       ORDER BY users_id DESC
//     `);

//     return res.status(200).json({
//       api_status: "success",
//       data: users,
//     });
//   } catch (error) {
//     console.error("Get Users Error:", error);

//     return res.status(500).json({
//       api_status: "failed",
//       message: "Something went wrong",
//     });
//   } finally {
//     if (connection) connection.release();
//   }
// };


export const getAllUsersController = async (req, res) => {
  let connection;

  try {
    connection = await db.getConnection();

    const [users] = await connection.query(`
      SELECT 
        id,
        name,
        email,
        empid,
        phone,
        type,
        is_active,
        is_disable,
        created_at,
        updated_at
      FROM users
      ORDER BY id DESC
    `);

    return res.status(200).json({
      api_status: "success",
      data: users,
    });

  } catch (error) {
    console.error("Get Users Error:", error);

    return res.status(500).json({
      api_status: "failed",
      message: "Something went wrong",
    });
  } finally {
    if (connection) connection.release();
  }
};



export const deleteUserController = async (req, res) => {
  let connection;

  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        api_status: "failed",
        message: "User ID is required",
      });
    }

    connection = await db.getConnection();

    const [check] = await connection.query(
      "SELECT users_id FROM users WHERE users_id = ?",
      [id]
    );

    if (check.length === 0) {
      return res.status(404).json({
        api_status: "not_found",
        message: "User not found",
      });
    }

    await connection.query(
      "DELETE FROM users WHERE users_id = ?",
      [id]
    );

    return res.status(200).json({
      api_status: "success",
      message: "User deleted successfully",
    });
  } catch (error) {
    console.error("Delete User Error:", error);
    return res.status(500).json({
      api_status: "failed",
      message: "Something went wrong",
    });
  } finally {
    if (connection) connection.release();
  }
};

export const updateUserlistController = async (req, res) => {
  let connection;

  try {
    const { id } = req.params;
    const { name, email, username, contact_number, address, status } = req.body;

    if (!id || !name || !email || !username) {
      return res.status(400).json({
        api_status: "failed",
        message: "Required fields missing",
      });
    }

    connection = await db.getConnection();

    await connection.query(
      `UPDATE users 
       SET name=?, email=?, username=?, contact_number=?, address=?, status=?
       WHERE users_id=?`,
      [
        name,
        email,
        username,
        contact_number || null,
        address || null,
        status || "active",
        id,
      ]
    );

    return res.status(200).json({
      api_status: "success",
      message: "User updated successfully",
    });
  } catch (error) {
    console.error("Update User Error:", error);
    return res.status(500).json({
      api_status: "failed",
      message: "Something went wrong",
    });
  } finally {
    if (connection) connection.release();
  }
};