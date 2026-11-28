const groupFinance = (() => {

  let currentGroupId = null;
  let expenseChart = null;
  let requestVersion = 0;

  const financeSection =
    document.getElementById("group-finance");

  const transactionForm =
    document.getElementById(
      "group-transaction-form"
    );

  const typeSelect =
    document.getElementById("group-type");

  const categorySelect =
    document.getElementById("group-category");

  const messageElement =
    document.getElementById("finance-message");

  const categories = [
    "식비",
    "교통",
    "숙박",
    "쇼핑",
    "문화",
    "회비",
    "기타"
  ];

  // =========================
  // 공통 함수
  // =========================

  function formatMoney(amount) {

    return Number(amount)
      .toLocaleString("ko-KR") + "원";
  }

  function getLocalDate() {

    const now = new Date();

    const year = now.getFullYear();

    const month = String(
      now.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      now.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function setText(id, value) {

    document.getElementById(id)
      .textContent = value;
  }

  function showMessage(message, success = false) {

    messageElement.textContent = message;

    messageElement.style.color =
      success ? "#16a34a" : "#dc2626";
  }

  function createCell(row, value, className = "") {

    const cell = document.createElement("td");

    cell.textContent = value;

    if (className) {
      cell.className = className;
    }

    row.appendChild(cell);

    return cell;
  }

  // =========================
  // 카테고리 변경
  // =========================

  function updateCategories() {

    categorySelect.replaceChildren();

    const options =
      typeSelect.value === "contribution"
        ? ["납입"]
        : categories;

    options.forEach(category => {

      const option =
        document.createElement("option");

      option.value = category;
      option.textContent = category;

      categorySelect.appendChild(option);
    });
  }

  typeSelect.addEventListener(
    "change",
    updateCategories
  );

  // =========================
  // 공동 자금 정보 조회
  // =========================

  async function refresh() {

    if (!currentGroupId) {
      return;
    }

    const groupId = currentGroupId;

    const version = ++requestVersion;

    try {

      const [
        summaryResponse,
        transactionResponse
      ] = await Promise.all([

        apiFetch(
          `/api/group-finance/${groupId}/summary`
        ),

        apiFetch(
          `/api/group-finance/${groupId}/transactions`
        )

      ]);

      if (
        !summaryResponse.ok ||
        !transactionResponse.ok
      ) {
        throw new Error("공동 자금 조회 실패");
      }

      const summary =
        await summaryResponse.json();

      const transactions =
        await transactionResponse.json();

      if (
        currentGroupId !== groupId ||
        version !== requestVersion
      ) {
        return;
      }

      renderSummary(summary);

      renderMembers(summary);

      renderTransactions(
        transactions,
        summary
      );

      renderExpenseChart(summary);

      renderSettlement(summary);

      financeSection.hidden = false;

    } catch (error) {

      if (
        currentGroupId !== groupId ||
        version !== requestVersion
      ) {
        return;
      }

      console.error(error);

      financeSection.hidden = false;

      showMessage(
        "공동 자금 정보를 불러오지 못했습니다."
      );
    }
  }

  // =========================
  // 그룹 열기
  // =========================

  async function open(groupId) {

    close();

    currentGroupId = groupId;

    transactionForm.reset();

    document.getElementById(
      "group-date"
    ).value = getLocalDate();

    updateCategories();

    showMessage("");

    await refresh();
  }

  // =========================
  // 그룹 닫기
  // =========================

  function close() {

    currentGroupId = null;

    requestVersion++;

    financeSection.hidden = true;

    showMessage("");

    if (expenseChart) {

      expenseChart.destroy();

      expenseChart = null;
    }

    [
      "finance-member-list",
      "group-transaction-list",
      "settlement-list",
      "finance-analysis",
      "settlement-message"
    ].forEach(id => {

      document.getElementById(id)
        .replaceChildren();
    });

    [
      "finance-contribution",
      "finance-expense",
      "finance-balance",
      "settlement-share",
      "settlement-refund",
      "settlement-additional"
    ].forEach(id => setText(id, "0원"));

    setText("finance-progress-rate", "0%");
    setText("finance-progress-text", "");

    document.getElementById(
      "finance-progress-bar"
    ).style.width = "0%";
  }

  // =========================
  // 자금 요약 표시
  // =========================

  function renderSummary(summary) {

    setText(
      "finance-contribution",
      formatMoney(summary.totalContribution)
    );

    setText(
      "finance-expense",
      formatMoney(summary.totalExpense)
    );

    setText(
      "finance-balance",
      formatMoney(summary.balance)
    );

    document.getElementById(
      "finance-balance"
    ).className =
      summary.balance >= 0
        ? "finance-positive"
        : "finance-negative";

    const progressBar =
      document.getElementById(
        "finance-progress-bar"
      );

    if (summary.targetAmount > 0) {

      setText(
        "finance-progress-rate",
        `${summary.progress.toFixed(1)}%`
      );

      progressBar.style.width =
        `${Math.min(summary.progress, 100)}%`;

      progressBar.style.background =
        summary.progress >= 100
          ? "#16a34a"
          : "#2563eb";

      setText(
        "finance-progress-text",
        `${formatMoney(summary.totalContribution)}
         / ${formatMoney(summary.targetAmount)}`
      );

    } else {

      setText(
        "finance-progress-rate",
        "미설정"
      );

      progressBar.style.width = "0%";

      setText(
        "finance-progress-text",
        "목표 모금액이 설정되지 않았습니다."
      );
    }
  }

  // =========================
  // 구성원별 납입 현황
  // =========================

  function renderMembers(summary) {

    const list = document.getElementById(
      "finance-member-list"
    );

    list.replaceChildren();

    const targetPerMember =
      summary.memberCount > 0
        ? summary.targetAmount / summary.memberCount
        : 0;

    summary.settlements.forEach(member => {

      const item =
        document.createElement("div");

      item.className = "finance-member";

      const header =
        document.createElement("div");

      header.className =
        "finance-member-header";

      const name =
        document.createElement("strong");

      name.textContent = member.name;

      const amount =
        document.createElement("strong");

      amount.textContent =
        formatMoney(member.contribution);

      header.append(name, amount);

      item.appendChild(header);

      if (targetPerMember > 0) {

        const rate =
          member.contribution /
          targetPerMember * 100;

        const track =
          document.createElement("div");

        track.className =
          "finance-member-track";

        const bar =
          document.createElement("div");

        bar.className =
          "finance-member-bar";

        bar.style.width =
          `${Math.min(rate, 100)}%`;

        bar.style.background =
          rate >= 100
            ? "#16a34a"
            : "#2563eb";

        track.appendChild(bar);

        const caption =
          document.createElement("div");

        caption.className =
          "finance-member-caption";

        caption.textContent =
          `개인 목표 약 ${formatMoney(
            Math.round(targetPerMember)
          )} · ${rate.toFixed(1)}% 달성`;

        item.append(track, caption);
      }

      list.appendChild(item);
    });
  }

  // =========================
  // 공동 거래 등록
  // =========================

  transactionForm.addEventListener(
    "submit",
    async event => {

      event.preventDefault();

      if (!currentGroupId) {
        return;
      }

      const groupId = currentGroupId;

      const button =
        transactionForm.querySelector(
          'button[type="submit"]'
        );

      const transaction = {

        type: typeSelect.value,

        category: categorySelect.value,

        amount: Number(
          document.getElementById(
            "group-amount"
          ).value
        ),

        date: document.getElementById(
          "group-date"
        ).value,

        description:
          document.getElementById(
            "group-transaction-description"
          ).value.trim()
      };

      button.disabled = true;

      try {

        const response = await apiFetch(
          `/api/group-finance/${groupId}/transactions`,
          {
            method: "POST",

            headers: {
              "Content-Type": "application/json"
            },

            body: JSON.stringify(transaction)
          }
        );

        const result = await response.json();

        if (currentGroupId !== groupId) {
          return;
        }

        if (!response.ok) {

          showMessage(result.message);

          return;
        }

        showMessage(
          "공동 거래가 등록되었습니다.",
          true
        );

        transactionForm.reset();

        document.getElementById(
          "group-date"
        ).value = getLocalDate();

        updateCategories();

        await refresh();

      } catch (error) {

        console.error(error);

        if (currentGroupId === groupId) {

          showMessage(
            "공동 거래 등록에 실패했습니다."
          );
        }

      } finally {

        button.disabled = false;
      }
    }
  );

  // =========================
  // 공동 거래 목록 표시
  // =========================

  function renderTransactions(
    transactions,
    summary
  ) {

    const list = document.getElementById(
      "group-transaction-list"
    );

    list.replaceChildren();

    document.getElementById(
      "finance-empty"
    ).hidden = transactions.length > 0;

    transactions.forEach(transaction => {

      const row =
        document.createElement("tr");

      const isContribution =
        transaction.type === "contribution";

      createCell(row, transaction.date);

      createCell(row, transaction.user_name);

      createCell(
        row,
        isContribution ? "납입" : "지출"
      );

      createCell(row, transaction.category);

      createCell(
        row,
        transaction.description || "-"
      );

      createCell(
        row,
        (isContribution ? "+" : "-") +
        formatMoney(transaction.amount),

        isContribution
          ? "finance-positive"
          : "finance-negative"
      );

      const actionCell = createCell(row, "");

      const canDelete =
        summary.currentRole === "owner" ||
        transaction.user_id ===
          summary.currentUserId;

      if (canDelete) {

        const button =
          document.createElement("button");

        button.type = "button";

        button.className =
          "finance-delete-btn";

        button.textContent = "삭제";

        button.addEventListener(
          "click",
          () => deleteTransaction(
            transaction.id,
            button
          )
        );

        actionCell.appendChild(button);

      } else {

        actionCell.textContent = "-";
      }

      list.appendChild(row);
    });
  }

  // =========================
  // 공동 거래 삭제
  // =========================

  async function deleteTransaction(
    transactionId,
    button
  ) {

    if (
      !currentGroupId ||
      !confirm("공동 거래를 삭제하시겠습니까?")
    ) {
      return;
    }

    const groupId = currentGroupId;

    button.disabled = true;

    try {

      const response = await apiFetch(
        `/api/group-finance/${groupId}/transactions/${transactionId}`,

        {
          method: "DELETE"
        }
      );

      const result = await response.json();

      if (currentGroupId !== groupId) {
        return;
      }

      if (!response.ok) {

        showMessage(result.message);

        return;
      }

      showMessage(
        "공동 거래가 삭제되었습니다.",
        true
      );

      await refresh();

    } catch (error) {

      console.error(error);

      if (currentGroupId === groupId) {

        showMessage(
          "공동 거래 삭제에 실패했습니다."
        );
      }

    } finally {

      button.disabled = false;
    }
  }

  // =========================
  // 공동 소비 분석 차트
  // =========================

  function renderExpenseChart(summary) {

    if (expenseChart) {

      expenseChart.destroy();

      expenseChart = null;
    }

    const canvas = document.getElementById(
      "group-expense-chart"
    );

    if (summary.categories.length === 0) {

      canvas.hidden = true;

      setText(
        "finance-analysis",
        "아직 등록된 공동 지출이 없습니다."
      );

      return;
    }

    const labels = summary.categories.map(
      item => item.category
    );

    const values = summary.categories.map(
      item => item.amount
    );

    const top = summary.categories[0];

    const rate =
      top.amount / summary.totalExpense * 100;

    setText(
      "finance-analysis",

      `가장 많은 지출이 발생한 카테고리는
       ${top.category}이며,
       ${formatMoney(top.amount)}을 사용했습니다.
       전체 공동 지출의 ${rate.toFixed(1)}%입니다.`
    );

    // Chart.js 로딩 실패 시에도
    // 나머지 기능은 정상적으로 사용

    if (typeof Chart === "undefined") {

      canvas.hidden = true;

      return;
    }

    canvas.hidden = false;

    expenseChart = new Chart(canvas, {

      type: "doughnut",

      data: {

        labels,

        datasets: [{

          data: values,

          backgroundColor: [
            "#3b82f6",
            "#10b981",
            "#f59e0b",
            "#ef4444",
            "#8b5cf6",
            "#06b6d4",
            "#94a3b8"
          ],

          borderWidth: 2,
          borderColor: "#ffffff"

        }]
      },

      options: {

        responsive: true,

        maintainAspectRatio: false,

        cutout: "65%",

        plugins: {

          legend: {
            position: "bottom"
          },

          tooltip: {

            callbacks: {

              label: context =>
                `${context.label}: ${
                  formatMoney(context.raw)
                }`
            }
          }
        }
      }
    });
  }

  // =========================
  // 자동 정산 결과
  // =========================

  function renderSettlement(summary) {

    setText(
      "settlement-share",
      formatMoney(summary.baseShare)
    );

    setText(
      "settlement-refund",
      formatMoney(summary.totalRefund)
    );

    setText(
      "settlement-additional",
      formatMoney(summary.totalAdditionalPayment)
    );

    const list = document.getElementById(
      "settlement-list"
    );

    list.replaceChildren();

    summary.settlements.forEach(member => {

      const row =
        document.createElement("tr");

      createCell(row, member.name);

      createCell(
        row,
        formatMoney(member.contribution)
      );

      createCell(
        row,
        formatMoney(member.share)
      );

      if (member.settlement > 0) {

        createCell(
          row,
          `${formatMoney(member.refund)} 반환`,
          "finance-positive"
        );

      } else if (member.settlement < 0) {

        createCell(
          row,

          `${formatMoney(
            member.additionalPayment
          )} 추가 납입`,

          "finance-negative"
        );

      } else {

        createCell(row, "추가 정산 없음");
      }

      list.appendChild(row);
    });

    let message;

    if (summary.balance > 0) {

      message =
        `현재 공동 잔액은 ${
          formatMoney(summary.balance)
        }입니다.`;

    } else if (summary.balance < 0) {

      message =
        `공동 자금이 ${
          formatMoney(Math.abs(summary.balance))
        } 부족합니다.`;

    } else {

      message =
        "현재 공동 잔액은 0원입니다.";
    }

    if (summary.totalAdditionalPayment > 0) {

      message +=
        ` 추가 납입 예정액 ${
          formatMoney(
            summary.totalAdditionalPayment
          )
        }을 반영한 후 반환할 수 있습니다.`;
    }

    if (summary.remainder > 0) {

      message +=
        ` 원 단위 정산을 위해 일부 구성원의
          부담액에 1원이 추가되었습니다.`;
    }

    message +=
      " 이 결과는 계산된 정산 예정 금액이며, 실제 송금은 이루어지지 않습니다.";

    setText(
      "settlement-message",
      message
    );
  }

  updateCategories();

  return {
    open,
    close,
    refresh
  };

})();