const express = require("express");
const path = require("path");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 서버 상태 확인
app.get("/api/health", (req, res) => {
  res.json({
    message: "Money Insight 서버 정상 작동!"
  });
});

// 거래 내역 전체 조회
app.get("/api/transactions", (req, res) => {
  db.all(
    "SELECT * FROM transactions ORDER BY date DESC, id DESC",
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(rows);
    }
  );
});

// 거래 내역 등록
app.post("/api/transactions", (req, res) => {
  const { type, category, amount, description, date } = req.body;
  const numericAmount = Number(amount);

  if (
    !["income", "expense"].includes(type) ||
    typeof category !== "string" ||
    !category.trim() ||
    !Number.isSafeInteger(numericAmount) ||
    numericAmount <= 0 ||
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(`${date}T00:00:00Z`))
  ) {
    return res.status(400).json({
      error: "올바른 거래 정보를 입력해주세요."
    });
  }

  db.run(
    `INSERT INTO transactions
     (type, category, amount, description, date)
     VALUES (?, ?, ?, ?, ?)`,
    [type, category.trim(), numericAmount, description || "", date],
    function (err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      res.status(201).json({
        id: this.lastID,
        message: "거래 내역 등록 성공"
      });
    }
  );
});

// 거래 내역 삭제
app.delete("/api/transactions/:id", (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: "잘못된 ID입니다." });
  }

  db.run(
    "DELETE FROM transactions WHERE id = ?",
    [id],
    function (err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      if (this.changes === 0) {
        return res.status(404).json({
          error: "거래 내역을 찾을 수 없습니다."
        });
      }

      res.json({ message: "삭제 성공" });
    }
  );
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`서버 실행: http://localhost:${PORT}`);
});
