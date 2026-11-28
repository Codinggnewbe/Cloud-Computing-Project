const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const db = new sqlite3.Database(
  path.join(__dirname, "money.db")
);

// SQL 실행 함수
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        reject(err);
      } else {
        resolve({
          lastID: this.lastID,
          changes: this.changes
        });
      }
    });
  });
}

// 여러 데이터 조회
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

// 단일 데이터 조회
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

// 데이터베이스 초기화
async function initializeDatabase() {
  await run("PRAGMA foreign_keys = ON");
  await run("BEGIN TRANSACTION");

  try {
    // 회원 테이블 생성
    await run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 기존 거래 테이블 구조 확인
    const transactionColumns = await all(
      "PRAGMA table_info(transactions)"
    );

    if (
      transactionColumns.length > 0 &&
      !transactionColumns.some(
        column => column.name === "user_id"
      )
    ) {
      await run(`
        ALTER TABLE transactions
        RENAME TO legacy_transactions
      `);
    }

    // 사용자별 거래 테이블 생성
    await run(`
      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        type TEXT NOT NULL
          CHECK(type IN ('income', 'expense')),
        category TEXT NOT NULL,
        amount INTEGER NOT NULL CHECK(amount > 0),
        description TEXT,
        date TEXT NOT NULL,
        FOREIGN KEY(user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // 기존 예산 테이블 구조 확인
    const budgetColumns = await all(
      "PRAGMA table_info(budgets)"
    );

    if (
      budgetColumns.length > 0 &&
      !budgetColumns.some(
        column => column.name === "user_id"
      )
    ) {
      await run(`
        ALTER TABLE budgets
        RENAME TO legacy_budgets
      `);
    }

    // 사용자별 월별 예산 테이블 생성
    await run(`
      CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        month TEXT NOT NULL,
        amount INTEGER NOT NULL CHECK(amount > 0),

        UNIQUE(user_id, month),

        FOREIGN KEY(user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // 거래 조회 성능 개선
    await run(`
      CREATE INDEX IF NOT EXISTS idx_transactions_user_date
      ON transactions(user_id, date)
    `);


    // =========================
    // 공동 가계부 거래 테이블
    // =========================

    await run(`
      CREATE TABLE IF NOT EXISTS group_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,

        type TEXT NOT NULL
          CHECK(type IN ('contribution', 'expense')),

        category TEXT NOT NULL,

        amount INTEGER NOT NULL
          CHECK(amount > 0),

        description TEXT DEFAULT '',
        date TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY(group_id)
          REFERENCES groups(id) ON DELETE CASCADE,

        FOREIGN KEY(user_id)
          REFERENCES users(id)
      )
    `);

    await run(`
      CREATE INDEX IF NOT EXISTS idx_group_transactions_group
      ON group_transactions(group_id)
    `);

    await run("COMMIT");

    // =========================
    // 공동 가계부 테이블 생성
    // =========================

    await run(`
      CREATE TABLE IF NOT EXISTS groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        target_amount INTEGER NOT NULL DEFAULT 0
          CHECK(target_amount >= 0),
        invite_code TEXT NOT NULL UNIQUE,
        owner_id INTEGER NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY(owner_id)
          REFERENCES users(id)
      )
    `);

    // =========================
    // 공동 가계부 구성원 테이블
    // =========================

    await run(`
      CREATE TABLE IF NOT EXISTS group_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member'
          CHECK(role IN ('owner', 'member')),
        joined_at TEXT DEFAULT CURRENT_TIMESTAMP,

        UNIQUE(group_id, user_id),

        FOREIGN KEY(group_id)
          REFERENCES groups(id) ON DELETE CASCADE,

        FOREIGN KEY(user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await run(`
      CREATE INDEX IF NOT EXISTS idx_group_members_user
      ON group_members(user_id)
    `);

    console.log("SQLite 데이터베이스 연결 성공");
    console.log("회원 테이블 준비 완료");
    console.log("거래 테이블 준비 완료");
    console.log("예산 테이블 준비 완료");
    console.log("공동 가계부 테이블 준비 완료");
    console.log("그룹 구성원 테이블 준비 완료");
    console.log("공동 거래 테이블 준비 완료");
  } catch (error) {
    await run("ROLLBACK");
    throw error;
  }
}

module.exports = {
  db,
  run,
  all,
  get,
  initializeDatabase
};