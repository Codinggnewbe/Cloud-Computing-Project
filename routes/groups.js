const express = require("express");
const crypto = require("crypto");

const { run, all, get } = require("../db");

const authenticateToken =
  require("../middleware/auth");

const router = express.Router();

// 모든 공동 가계부 API에 인증 적용
router.use(authenticateToken);

// 비동기 오류 처리
function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next))
      .catch(next);
  };
}

// =========================
// 초대 코드 생성
// =========================

function generateInviteCode() {
  const characters =
    "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let code = "";

  for (let i = 0; i < 6; i++) {
    code += characters[
      crypto.randomInt(characters.length)
    ];
  }

  return code;
}

// =========================
// 그룹 참여 권한 확인
// =========================

async function checkMembership(groupId, userId) {
  return await get(
    `SELECT *
     FROM group_members
     WHERE group_id = ? AND user_id = ?`,
    [groupId, userId]
  );
}

// =========================
// 내가 참여한 그룹 조회
// =========================

router.get(
  "/",
  asyncHandler(async (req, res) => {

    const groups = await all(
      `SELECT
         g.id,
         g.name,
         g.description,
         g.target_amount,
         g.invite_code,
         g.owner_id,
         g.created_at,
         gm.role,

         (
           SELECT COUNT(*)
           FROM group_members
           WHERE group_id = g.id
         ) AS member_count

       FROM groups g

       JOIN group_members gm
         ON g.id = gm.group_id

       WHERE gm.user_id = ?

       ORDER BY g.created_at DESC, g.id DESC`,

      [req.user.userId]
    );

    res.json(groups);
  })
);

// =========================
// 공동 가계부 생성
// =========================

router.post(
  "/",
  asyncHandler(async (req, res) => {

    const {
      name,
      description = "",
      targetAmount = 0
    } = req.body || {};

    const amount = Number(targetAmount);

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 50 ||
      typeof description !== "string" ||
      description.length > 200 ||
      !Number.isSafeInteger(amount) ||
      amount < 0
    ) {
      return res.status(400).json({
        message: "올바른 그룹 정보를 입력해주세요."
      });
    }

    let result;
    let inviteCode;

    // 초대 코드 충돌 시 재시도
    for (let attempt = 0; attempt < 10; attempt++) {

      inviteCode = generateInviteCode();

      try {

        result = await run(
          `INSERT INTO groups
           (
             name,
             description,
             target_amount,
             invite_code,
             owner_id
           )
           VALUES (?, ?, ?, ?, ?)`,
          [
            name.trim(),
            description.trim(),
            amount,
            inviteCode,
            req.user.userId
          ]
        );

        break;

      } catch (error) {

        if (
          error.code !== "SQLITE_CONSTRAINT" ||
          !error.message.includes("groups.invite_code")
        ) {
          throw error;
        }

      }
    }

    if (!result) {
      return res.status(500).json({
        message: "초대 코드 생성에 실패했습니다."
      });
    }

    const groupId = result.lastID;

    try {

      // 그룹 생성자를 관리자로 등록
      await run(
        `INSERT INTO group_members
         (group_id, user_id, role)
         VALUES (?, ?, 'owner')`,
        [
          groupId,
          req.user.userId
        ]
      );

    } catch (error) {

      // 구성원 등록 실패 시 생성된 그룹 제거
      await run(
        "DELETE FROM groups WHERE id = ?",
        [groupId]
      );

      throw error;
    }

    res.status(201).json({
      message: "공동 가계부가 생성되었습니다.",
      groupId: groupId,
      inviteCode: inviteCode
    });
  })
);

// =========================
// 초대 코드로 그룹 참여
// =========================

router.post(
  "/join",
  asyncHandler(async (req, res) => {

    const { inviteCode } = req.body || {};

    if (
      typeof inviteCode !== "string" ||
      !/^[A-Z2-9]{6}$/.test(
        inviteCode.trim().toUpperCase()
      )
    ) {
      return res.status(400).json({
        message: "올바른 초대 코드를 입력해주세요."
      });
    }

    const code =
      inviteCode.trim().toUpperCase();

    const group = await get(
      `SELECT id, name
       FROM groups
       WHERE invite_code = ?`,
      [code]
    );

    if (!group) {
      return res.status(404).json({
        message: "유효하지 않은 초대 코드입니다."
      });
    }

    const membership = await checkMembership(
      group.id,
      req.user.userId
    );

    if (membership) {
      return res.status(409).json({
        message: "이미 참여하고 있는 그룹입니다."
      });
    }

    const result = await run(
      `INSERT INTO group_members
       (group_id, user_id, role)
       VALUES (?, ?, 'member')
       ON CONFLICT(group_id, user_id)
       DO NOTHING`,
      [
        group.id,
        req.user.userId
      ]
    );

    if (result.changes === 0) {
      return res.status(409).json({
        message: "이미 참여하고 있는 그룹입니다."
      });
    }

    res.status(201).json({
      message: `${group.name} 그룹에 참여했습니다.`,
      groupId: group.id
    });
  })
);

// =========================
// 그룹 상세 정보 조회
// =========================

router.get(
  "/:id",
  asyncHandler(async (req, res) => {

    const groupId = Number(req.params.id);

    if (
      !Number.isSafeInteger(groupId) ||
      groupId <= 0
    ) {
      return res.status(400).json({
        message: "잘못된 그룹 ID입니다."
      });
    }

    const membership = await checkMembership(
      groupId,
      req.user.userId
    );

    if (!membership) {
      return res.status(403).json({
        message: "그룹에 접근할 권한이 없습니다."
      });
    }

    const group = await get(
      `SELECT *
       FROM groups
       WHERE id = ?`,
      [groupId]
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
         gm.role,
         gm.joined_at

       FROM group_members gm

       JOIN users u
         ON gm.user_id = u.id

       WHERE gm.group_id = ?

       ORDER BY
         CASE
           WHEN gm.role = 'owner' THEN 0
           ELSE 1
         END,
         gm.joined_at`,

      [groupId]
    );

    res.json({
      ...group,
      role: membership.role,
      members: members
    });
  })
);

module.exports = router;