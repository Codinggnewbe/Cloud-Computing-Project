const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const db = new sqlite3.Database(
  path.join(__dirname, "money.db"),
  (err) => {
    if (err) {
      console.error("DB 연결 실패:", err.message);
    } else {
      console.log("SQLite 데이터베이스 연결 성공");
    }
  }
);

db.run(`
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    category TEXT NOT NULL,
    amount INTEGER NOT NULL,
    description TEXT,
    date TEXT NOT NULL
  )
`);

// =========================
// 월별 예산 테이블 생성
// =========================

db.run(`
  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL CHECK(amount > 0)
  )
`, (error) => {
  if (error) {
    console.error("예산 테이블 생성 실패:", error.message);
  } else {
    console.log("예산 테이블 준비 완료");
  }
});

module.exports = db;
