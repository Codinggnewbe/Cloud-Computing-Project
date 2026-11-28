const createGroupForm =
  document.getElementById("create-group-form");

const joinGroupForm =
  document.getElementById("join-group-form");

const groupList =
  document.getElementById("group-list");

const groupEmpty =
  document.getElementById("group-empty");

const groupDetail =
  document.getElementById("group-detail");

const groupMessage =
  document.getElementById("group-message");

let selectedGroupId = null;
let selectedInviteCode = "";

// =========================
// 금액 형식
// =========================

function formatMoney(amount) {
  return Number(amount)
    .toLocaleString("ko-KR") + "원";
}

// =========================
// 메시지 표시
// =========================

function showMessage(message, success = false) {

  groupMessage.textContent = message;

  groupMessage.style.color =
    success ? "#16a34a" : "#dc2626";
}

// =========================
// 그룹 목록 조회
// =========================

async function loadGroups() {

  try {

    const response = await apiFetch(
      "/api/groups"
    );

    if (!response.ok) {
      throw new Error("그룹 조회 실패");
    }

    const groups = await response.json();

    groupList.replaceChildren();

    groupEmpty.hidden = groups.length > 0;

    groups.forEach(group => {

      const card = document.createElement("div");
      card.className = "group-item";

      const name = document.createElement("h3");
      name.textContent = group.name;

      const role = document.createElement("span");

      role.className =
        group.role === "owner"
          ? "group-role owner"
          : "group-role";

      role.textContent =
        group.role === "owner"
          ? "관리자"
          : "구성원";

      const description =
        document.createElement("p");

      description.textContent =
        group.description || "그룹 설명 없음";

      const members =
        document.createElement("p");

      members.textContent =
        `구성원 ${group.member_count}명`;

      const target =
        document.createElement("div");

      target.className = "group-target";

      target.textContent =
        group.target_amount > 0
          ? formatMoney(group.target_amount)
          : "목표 금액 미설정";

      const button =
        document.createElement("button");

      button.type = "button";
      button.className = "group-open-btn";
      button.textContent = "공동 가계부 열기";

      button.addEventListener("click", () => {
        loadGroupDetail(group.id);
      });

      card.append(
        name,
        role,
        description,
        members,
        target,
        button
      );

      groupList.appendChild(card);
    });

  } catch (error) {

    console.error(error);

    showMessage(
      "공동 가계부 목록을 불러오지 못했습니다."
    );
  }
}

// =========================
// 공동 가계부 생성
// =========================

createGroupForm.addEventListener(
  "submit",
  async (event) => {

    event.preventDefault();

    const name =
      document.getElementById(
        "group-name"
      ).value.trim();

    const description =
      document.getElementById(
        "group-description"
      ).value.trim();

    const targetAmount = Number(
      document.getElementById(
        "target-amount"
      ).value
    );

    const button =
      createGroupForm.querySelector(
        'button[type="submit"]'
      );

    button.disabled = true;

    try {

      const response = await apiFetch(
        "/api/groups",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            name,
            description,
            targetAmount
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {

        showMessage(result.message);

        return;
      }

      showMessage(
        `공동 가계부 생성 완료! 초대 코드: ${result.inviteCode}`,
        true
      );

      createGroupForm.reset();

      await loadGroups();

      await loadGroupDetail(result.groupId);

    } catch (error) {

      console.error(error);

      showMessage(
        "공동 가계부 생성에 실패했습니다."
      );

    } finally {

      button.disabled = false;
    }
  }
);

// =========================
// 초대 코드로 그룹 참여
// =========================

joinGroupForm.addEventListener(
  "submit",
  async (event) => {

    event.preventDefault();

    const inviteCode =
      document.getElementById(
        "invite-code"
      ).value.trim().toUpperCase();

    const button =
      joinGroupForm.querySelector(
        'button[type="submit"]'
      );

    button.disabled = true;

    try {

      const response = await apiFetch(
        "/api/groups/join",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            inviteCode
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {

        showMessage(result.message);

        return;
      }

      showMessage(result.message, true);

      joinGroupForm.reset();

      await loadGroups();

      await loadGroupDetail(result.groupId);

    } catch (error) {

      console.error(error);

      showMessage(
        "공동 가계부 참여에 실패했습니다."
      );

    } finally {

      button.disabled = false;
    }
  }
);

// =========================
// 그룹 상세 조회
// =========================

async function loadGroupDetail(groupId) {

  groupFinance.close();

  groupDetail.hidden = true;

  selectedInviteCode = "";

  selectedGroupId = groupId;

  try {

    const response = await apiFetch(
      `/api/groups/${groupId}`
    );

    const group = await response.json();

    // 다른 그룹을 선택한 경우 이전 응답 무시
    if (selectedGroupId !== groupId) {
      return;
    }

    if (!response.ok) {

      showMessage(group.message);

      groupDetail.hidden = true;

      return;
    }

    selectedInviteCode = group.invite_code;

    document.getElementById(
      "detail-name"
    ).textContent = group.name;

    document.getElementById(
      "detail-description"
    ).textContent =
      group.description || "그룹 설명 없음";

    document.getElementById(
      "detail-target"
    ).textContent =
      group.target_amount > 0
        ? formatMoney(group.target_amount)
        : "미설정";

    document.getElementById(
      "detail-member-count"
    ).textContent =
      `${group.members.length}명`;

    document.getElementById(
      "detail-invite-code"
    ).textContent = group.invite_code;

    renderMembers(group.members);

    groupDetail.hidden = false;

    await groupFinance.open(groupId);

    if (selectedGroupId !== groupId) {
    return;
    }

    groupDetail.scrollIntoView({
    behavior: "smooth"
    });

  } catch (error) {

    console.error(error);

    showMessage(
      "그룹 상세 정보를 불러오지 못했습니다."
    );
  }
}

// =========================
// 구성원 목록 표시
// =========================

function renderMembers(members) {

  const memberList =
    document.getElementById("member-list");

  memberList.replaceChildren();

  members.forEach(member => {

    const row = document.createElement("div");
    row.className = "member-item";

    const name = document.createElement("span");

    name.className = "member-name";
    name.textContent = member.name;

    const role = document.createElement("span");

    role.className =
      member.role === "owner"
        ? "group-role owner"
        : "group-role";

    role.textContent =
      member.role === "owner"
        ? "관리자"
        : "구성원";

    row.append(name, role);

    memberList.appendChild(row);
  });
}

// =========================
// 초대 코드 복사
// =========================

document.getElementById(
  "copy-invite-btn"
).addEventListener("click", async () => {

  if (!selectedInviteCode) {
    return;
  }

  try {

    await navigator.clipboard.writeText(
      selectedInviteCode
    );

    alert("초대 코드가 복사되었습니다.");

  } catch (error) {

    alert(
      `초대 코드: ${selectedInviteCode}`
    );
  }
});

// =========================
// 상세 화면 닫기
// =========================

document.getElementById(
  "close-detail-btn"
).addEventListener("click", () => {

  groupFinance.close();

  groupDetail.hidden = true;

  selectedGroupId = null;
  selectedInviteCode = "";
});

// =========================
// 로그아웃
// =========================

document.getElementById(
  "logout-btn"
).addEventListener("click", () => {

  if (confirm("로그아웃하시겠습니까?")) {
    logout();
  }
});

// =========================
// 초기 실행
// =========================

async function initializeApp() {

  if (!getToken()) {

    logout();

    return;
  }

  try {

    const user = await getCurrentUser();

    document.getElementById(
      "user-name"
    ).textContent = `${user.name}님`;

    document.getElementById(
      "dashboard"
    ).hidden = false;

    await loadGroups();

  } catch (error) {

    console.error(error);

    logout();
  }
}

window.addEventListener("pageshow", (event) => {

  if (event.persisted) {

    groupFinance.close();

    document.getElementById(
      "dashboard"
    ).hidden = true;

    groupDetail.hidden = true;

    selectedGroupId = null;
    selectedInviteCode = "";

    groupList.replaceChildren();

    initializeApp();
  }
});

initializeApp();