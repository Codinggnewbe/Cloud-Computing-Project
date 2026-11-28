require("dotenv").config();

const express = require("express");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const {
  run,
  all,
  get,
  initializeDatabase
} = require("./db");

const authenticateToken = require("./middleware/auth");
const groupRoutes = require("./routes/groups");
const groupFinanceRoutes = require("./routes/groupTransactions");

const app = express();
const PORT = process.env.PORT || 3000;

// JWT 비밀키 확인
if (
  !process.env.JWT_SECRET ||
  process.env.JWT_SECRET.length < 32
) {
  console.error("JWT_SECRET을 안전하게 설정해주세요.");
  process.exit(1);
}

app.use(express.json({ limit: "16kb" }));

// API 응답 캐시 방지
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.use(
  express.static(path.join(__dirname, "public"))
);

// 비동기 오류 처리
function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next))
      .catch(next);
  };
}

// =========================
// 서버 상태 확인
// =========================

app.get("/api/health", (req, res) => {
  res.json({
    message: "EMM 서버 정상 작동!"
  });
});

// =========================
// 회원가입
// =========================

app.post(
  "/api/auth/register",
  asyncHandler(async (req, res) => {

    const {
      name,
      email,
      password
    } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "모든 정보를 입력해주세요."
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail =
      email.trim().toLowerCase();

    if (
      normalizedName.length < 2 ||
      normalizedName.length > 30
    ) {
      return res.status(400).json({
        message: "이름은 2~30자로 입력해주세요."
      });
    }

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail
      )
    ) {
      return res.status(400).json({
        message: "올바른 이메일을 입력해주세요."
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "비밀번호는 8자 이상, 72바이트 이하로 입력해주세요."
      });
    }

    const existingUser = await get(
      "SELECT id FROM users WHERE email = ?",
      [normalizedEmail]
    );

    if (existingUser) {
      return res.status(409).json({
        message: "이미 사용 중인 이메일입니다."
      });
    }

    // 비밀번호 해싱
    const passwordHash =
      await bcrypt.hash(password, 12);

    try {
      await run(
        `INSERT INTO users
         (name, email, password_hash)
         VALUES (?, ?, ?)`,
        [
          normalizedName,
          normalizedEmail,
          passwordHash
        ]
      );

    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT") {
        return res.status(409).json({
          message: "이미 사용 중인 이메일입니다."
        });
      }

      throw error;
    }

    res.status(201).json({
      message: "회원가입이 완료되었습니다."
    });
  })
);

// =========================
// 로그인
// =========================

app.post(
  "/api/auth/login",
  asyncHandler(async (req, res) => {

    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "올바른 로그인 정보를 입력해주세요."
      });
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    const user = await get(
      "SELECT * FROM users WHERE email = ?",
      [normalizedEmail]
    );

    if (!user) {
      return res.status(401).json({
        message: "이메일 또는 비밀번호가 올바르지 않습니다."
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isMatch) {
      return res.status(401).json({
        message: "이메일 또는 비밀번호가 올바르지 않습니다."
      });
    }

    // JWT 발급
    const token = jwt.sign(
      {
        userId: user.id
      },
      process.env.JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn: "8h"
      }
    );

    res.json({
      message: "로그인 성공",
      token: token,

      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  })
);

// =========================
// 로그인 사용자 정보 조회
// =========================

app.get(
  "/api/auth/me",
  authenticateToken,
  asyncHandler(async (req, res) => {

    const user = await get(
      `SELECT id, name, email, created_at
       FROM users
       WHERE id = ?`,
      [req.user.userId]
    );

    if (!user) {
      return res.status(401).json({
        message: "사용자를 찾을 수 없습니다."
      });
    }

    res.json(user);
  })
);

// =========================
// 사용자별 거래 내역 조회
// =========================

app.get(
  "/api/transactions",
  authenticateToken,
  asyncHandler(async (req, res) => {

    const transactions = await all(
      `SELECT *
       FROM transactions
       WHERE user_id = ?
       ORDER BY date DESC, id DESC`,
      [req.user.userId]
    );

    res.json(transactions);
  })
);

// =========================
// 사용자별 거래 내역 등록
// =========================

app.post(
  "/api/transactions",
  authenticateToken,
  asyncHandler(async (req, res) => {

    const {
      type,
      category,
      amount,
      description,
      date
    } = req.body || {};

    const numericAmount = Number(amount);

    const categories = {
      income: ["급여", "용돈", "부수입", "기타"],
      expense: ["식비", "교통", "쇼핑", "주거", "문화", "기타"]
    };

    if (
      !["income", "expense"].includes(type) ||
      !categories[type].includes(category) ||
      !Number.isSafeInteger(numericAmount) ||
      numericAmount <= 0 ||
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(
        Date.parse(`${date}T00:00:00Z`)
      ) ||
      new Date(`${date}T00:00:00Z`)
        .toISOString().slice(0, 10) !== date ||
      (
        description != null &&
        (
          typeof description !== "string" ||
          description.length > 100
        )
      )
    ) {
      return res.status(400).json({
        message: "올바른 거래 정보를 입력해주세요."
      });
    }

    const result = await run(
      `INSERT INTO transactions
       (
         user_id,
         type,
         category,
         amount,
         description,
         date
       )
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.userId,
        type,
        category,
        numericAmount,
        description || "",
        date
      ]
    );

    res.status(201).json({
      id: result.lastID,
      message: "거래 내역 등록 성공"
    });
  })
);

// =========================
// 사용자별 거래 내역 삭제
// =========================

app.delete(
  "/api/transactions/:id",
  authenticateToken,
  asyncHandler(async (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "잘못된 거래 ID입니다."
      });
    }

    const result = await run(
      `DELETE FROM transactions
       WHERE id = ? AND user_id = ?`,
      [
        id,
        req.user.userId
      ]
    );

    if (result.changes === 0) {
      return res.status(404).json({
        message: "거래 내역을 찾을 수 없습니다."
      });
    }

    res.json({
      message: "삭제 성공"
    });
  })
);

// =========================
// 사용자별 월별 예산 조회
// =========================

app.get(
  "/api/budgets/:month",
  authenticateToken,
  asyncHandler(async (req, res) => {

    const { month } = req.params;

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({
        message: "올바르지 않은 날짜 형식입니다."
      });
    }

    const budget = await get(
      `SELECT month, amount
       FROM budgets
       WHERE user_id = ? AND month = ?`,
      [
        req.user.userId,
        month
      ]
    );

    if (!budget) {
      return res.json({
        month: month,
        amount: 0
      });
    }

    res.json(budget);
  })
);

// =========================
// 사용자별 월별 예산 저장
// =========================

app.put(
  "/api/budgets/:month",
  authenticateToken,
  asyncHandler(async (req, res) => {

    const { month } = req.params;
    const amount = Number(req.body?.amount);

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({
        message: "올바르지 않은 날짜 형식입니다."
      });
    }

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return res.status(400).json({
        message: "예산은 0원보다 큰 정수여야 합니다."
      });
    }

    await run(
      `INSERT INTO budgets
       (user_id, month, amount)
       VALUES (?, ?, ?)

       ON CONFLICT(user_id, month)
       DO UPDATE SET amount = excluded.amount`,
      [
        req.user.userId,
        month,
        amount
      ]
    );

    res.json({
      message: "예산이 저장되었습니다.",
      month: month,
      amount: amount
    });
  })
);

// =========================
// 공동 가계부 API
// =========================

app.use("/api/groups", groupRoutes);
app.use("/api/group-finance", groupFinanceRoutes);

// =========================
// 서버 오류 처리
// =========================

app.use((error, req, res, next) => {
  console.error(error);

  if (res.headersSent) {
    return next(error);
  }

  if (error.status === 400) {
    return res.status(400).json({
      message: "잘못된 요청입니다."
    });
  }

  res.status(500).json({
    message: "서버에서 오류가 발생했습니다."
  });
});

// =========================
// 서버 시작
// =========================

async function startServer() {
  try {
    await initializeDatabase();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `EMM 서버 실행: http://localhost:${PORT}`
      );
    });

  } catch (error) {
    console.error("서버 시작 실패:", error);
    process.exit(1);
  }
}

startServer();