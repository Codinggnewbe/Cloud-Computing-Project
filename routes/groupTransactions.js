const express = require("express");

const { run, all, get } = require("../db");

const authenticateToken =
  require("../middleware/auth");

const router = express.Router();

router.use(authenticateToken);

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next))
      .catch(next);
  };
}

const expenseCategories = [
  "식비",
  "교통",
  "숙박",
  "쇼핑",
  "문화",
  "회비",
  "기타"
];

// =========================
// 날짜 유효성 확인
// =========================

function isValidDate(date) {

  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    return false;
  }

  const parsed = new Date(
    date + "T00:00:00Z"
  );

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

// =========================
// 그룹 접근 권한 확인
// =========================

router.use(
  "/:groupId",
  asyncHandler(async (req, res, next) => {

    const groupId = Number(req.params.groupId);

    if (
      !Number.isSafeInteger(groupId) ||
      groupId <= 0
    ) {
      return res.status(400).json({
        message: "잘못된 그룹 ID입니다."
      });
    }

    const membership = await get(
      `SELECT *
       FROM group_members
       WHERE group_id = ?
         AND user_id = ?`,
      [
        groupId,
        req.user.userId
      ]
    );

    if (!membership) {
      return res.status(403).json({
        message: "그룹 접근 권한이 없습니다."
      });
    }

    req.groupId = groupId;
    req.membership = membership;

    next();
  })
);

// =========================
// 공동 거래 내역 조회
// =========================

router.get(
  "/:groupId/transactions",
  asyncHandler(async (req, res) => {

    const transactions = await all(
      `SELECT
         gt.*,
         u.name AS user_name

       FROM group_transactions gt

       JOIN users u
         ON gt.user_id = u.id

       WHERE gt.group_id = ?

       ORDER BY gt.date DESC, gt.id DESC`,

      [req.groupId]
    );

    res.json(transactions);
  })
);

// =========================
// 공동 거래 등록
// =========================

router.post(
  "/:groupId/transactions",
  asyncHandler(async (req, res) => {

    const {
      type,
      category,
      amount,
      description = "",
      date
    } = req.body || {};

    console.log("전달받은 데이터:", req.body);
    console.log("거래 유형:", type);
    console.log("금액:", amount);
    console.log("금액 자료형:", typeof amount);
    console.log("정수 여부:", Number.isSafeInteger(amount));
    console.log("날짜:", date);
    console.log("날짜 유효성:", isValidDate(date));
    console.log("설명 자료형:", typeof description);

    if (
      !["contribution", "expense"].includes(type) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 1000000000 ||
      typeof description !== "string" ||
      description.length > 100 ||
      !isValidDate(date)
    ) {
      return res.status(400).json({
        message: "올바른 거래 정보를 입력해주세요."
      });
    }

    let finalCategory;

    if (type === "contribution") {

      finalCategory = "납입";

    } else {

      if (!expenseCategories.includes(category)) {
        return res.status(400).json({
          message: "올바른 지출 카테고리를 선택해주세요."
        });
      }

      finalCategory = category;
    }

    const result = await run(
      `INSERT INTO group_transactions
       (
         group_id,
         user_id,
         type,
         category,
         amount,
         description,
         date
       )
       VALUES (?, ?, ?, ?, ?, ?, ?)`,

      [
        req.groupId,
        req.user.userId,
        type,
        finalCategory,
        amount,
        description.trim(),
        date
      ]
    );

    res.status(201).json({
      message: "공동 거래가 등록되었습니다.",
      id: result.lastID
    });
  })
);

// =========================
// 공동 거래 삭제
// =========================

router.delete(
  "/:groupId/transactions/:id",
  asyncHandler(async (req, res) => {

    const transactionId = Number(req.params.id);

    if (
      !Number.isSafeInteger(transactionId) ||
      transactionId <= 0
    ) {
      return res.status(400).json({
        message: "잘못된 거래 ID입니다."
      });
    }

    const result = await run(
      `DELETE FROM group_transactions
       WHERE id = ?
         AND group_id = ?
         AND (
           user_id = ?
           OR ? = 'owner'
         )`,

      [
        transactionId,
        req.groupId,
        req.user.userId,
        req.membership.role
      ]
    );

    if (result.changes === 0) {
      return res.status(404).json({
        message: "거래가 없거나 삭제 권한이 없습니다."
      });
    }

    res.json({
      message: "거래가 삭제되었습니다."
    });
  })
);

// =========================
// 공동 자금 요약 및 정산
// =========================

router.get(
  "/:groupId/summary",
  asyncHandler(async (req, res) => {

    const group = await get(
      `SELECT id, name, target_amount
       FROM groups
       WHERE id = ?`,

      [req.groupId]
    );

    if (!group) {
      return res.status(404).json({
        message: "그룹을 찾을 수 없습니다."
      });
    }

    const members = await all(
      `SELECT
         u.id,
         u.name,
         gm.role

       FROM group_members gm

       JOIN users u
         ON gm.user_id = u.id

       WHERE gm.group_id = ?

       ORDER BY u.id ASC`,

      [req.groupId]
    );

    const transactions = await all(
      `SELECT user_id, type, category, amount
       FROM group_transactions
       WHERE group_id = ?`,

      [req.groupId]
    );

    let totalContribution = 0;
    let totalExpense = 0;

    const contributionMap = new Map();
    const categoryMap = new Map();

    transactions.forEach(transaction => {

      if (transaction.type === "contribution") {

        totalContribution += transaction.amount;

        contributionMap.set(
          transaction.user_id,
          (contributionMap.get(
            transaction.user_id
          ) || 0) + transaction.amount
        );

      } else {

        totalExpense += transaction.amount;

        categoryMap.set(
          transaction.category,
          (categoryMap.get(
            transaction.category
          ) || 0) + transaction.amount
        );
      }
    });

    const balance =
      totalContribution - totalExpense;

    const memberCount = members.length;

    const baseShare = memberCount > 0
      ? Math.floor(totalExpense / memberCount)
      : 0;

    const remainder = memberCount > 0
      ? totalExpense % memberCount
      : 0;

    // =========================
    // 구성원별 정산 계산
    // =========================

    const settlements = members.map(
      (member, index) => {

        const contribution =
          contributionMap.get(member.id) || 0;

        const share =
          baseShare + (index < remainder ? 1 : 0);

        const settlement =
          contribution - share;

        return {
          userId: member.id,
          name: member.name,
          role: member.role,
          contribution,
          share,
          settlement,

          refund: Math.max(settlement, 0),

          additionalPayment:
            Math.max(-settlement, 0)
        };
      }
    );

    const categories = Array.from(
      categoryMap,
      ([category, amount]) => ({
        category,
        amount
      })
    ).sort((a, b) => b.amount - a.amount);

    const targetAmount = group.target_amount;

    const progress = targetAmount > 0
      ? totalContribution / targetAmount * 100
      : 0;

    const totalRefund = settlements.reduce(
      (sum, member) => sum + member.refund,
      0
    );

    const totalAdditionalPayment =
      settlements.reduce(
        (sum, member) =>
          sum + member.additionalPayment,
        0
      );

    res.json({
      groupId: group.id,
      groupName: group.name,

      targetAmount,
      totalContribution,
      totalExpense,
      balance,
      memberCount,
      progress,

      baseShare,
      remainder,

      settlements,
      categories,

      totalRefund,
      totalAdditionalPayment,

      currentUserId: req.user.userId,
      currentRole: req.membership.role
    });
  })
);

module.exports = router;