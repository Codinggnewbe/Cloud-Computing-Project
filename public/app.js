const form = document.getElementById("transaction-form");
const typeInput = document.getElementById("type");
const categoryInput = document.getElementById("category");
const amountInput = document.getElementById("amount");
const dateInput = document.getElementById("date");
const descriptionInput = document.getElementById("description");
const transactionList = document.getElementById("transaction-list");
const emptyMessage = document.getElementById("empty-message");

const categories = {
  expense: ["식비", "교통", "쇼핑", "주거", "문화", "기타"],
  income: ["급여", "용돈", "부수입", "기타"]
};

let categoryChart = null;

// 월별 예산 관리 변수

const budgetForm =
  document.getElementById("budget-form");

const budgetAmountInput =
  document.getElementById("budget-amount");

let monthlyBudget = 0;
let currentMonthlyExpense = 0;
let budgetLoaded = false;

// =========================
// 카테고리 설정
// =========================

function updateCategories() {
  categoryInput.replaceChildren();

  categories[typeInput.value].forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categoryInput.appendChild(option);
  });
}

// =========================
// 금액 및 날짜 형식
// =========================

function formatMoney(amount) {
  return Number(amount).toLocaleString("ko-KR") + "원";
}

function getLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// =========================
// 거래 내역 조회
// =========================

async function loadTransactions() {
  try {
    const response = await apiFetch("/api/transactions");

    if (!response.ok) {
      throw new Error("거래 내역 조회 실패");
    }

    const transactions = await response.json();

    transactionList.replaceChildren();

    emptyMessage.style.display =
      transactions.length === 0 ? "block" : "none";

    const currentMonth = getLocalDate().slice(0, 7);

    let income = 0;
    let expense = 0;

    transactions.forEach(transaction => {
      if (transaction.date.startsWith(currentMonth)) {
        if (transaction.type === "income") {
          income += transaction.amount;
        } else {
          expense += transaction.amount;
        }
      }

      const tr = document.createElement("tr");

      const values = [
        transaction.date,
        transaction.type === "income" ? "수입" : "지출",
        transaction.category,
        transaction.description || "-",
        formatMoney(transaction.amount)
      ];

      values.forEach((value, index) => {
        const td = document.createElement("td");
        td.textContent = value;

        if (index === 4) {
          td.className = transaction.type;
        }

        tr.appendChild(td);
      });

      const actionCell = document.createElement("td");
      const deleteButton = document.createElement("button");

      deleteButton.textContent = "삭제";
      deleteButton.className = "delete-btn";

      deleteButton.addEventListener("click", () => {
        deleteTransaction(transaction.id);
      });

      actionCell.appendChild(deleteButton);
      tr.appendChild(actionCell);
      transactionList.appendChild(tr);
    });

    document.getElementById("income-total").textContent =
      formatMoney(income);

    document.getElementById("expense-total").textContent =
      formatMoney(expense);

    document.getElementById("balance-total").textContent =
      formatMoney(income - expense);

    // 월별 예산 관리 갱신
    currentMonthlyExpense = expense;
    updateBudgetUI();

    // 소비 분석 기능 실행
    analyzeTransactions(transactions);

  } catch (error) {
    console.error(error);
    alert("거래 내역을 불러오지 못했습니다.");
  }
}

// =========================
// 거래 내역 등록
// =========================

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const transaction = {
    type: typeInput.value,
    category: categoryInput.value,
    amount: Number(amountInput.value),
    date: dateInput.value,
    description: descriptionInput.value.trim()
  };

  try {
    const response = await apiFetch("/api/transactions", {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify(transaction)
    });

    if (!response.ok) {
      throw new Error("거래 등록 실패");
    }

    form.reset();
    dateInput.value = getLocalDate();

    updateCategories();
    await loadTransactions();

  } catch (error) {
    console.error(error);
    alert("거래 내역 등록에 실패했습니다.");
  }
});

// =========================
// 거래 내역 삭제
// =========================

async function deleteTransaction(id) {
  if (!confirm("이 거래 내역을 삭제할까요?")) {
    return;
  }

  try {
    const response = await apiFetch(`/api/transactions/${id}`, {
      method: "DELETE"
    });

    if (!response.ok) {
      throw new Error("삭제 실패");
    }

    await loadTransactions();

  } catch (error) {
    console.error(error);
    alert("거래 내역 삭제에 실패했습니다.");
  }
}

// =========================
// 소비 패턴 분석
// =========================

function analyzeTransactions(transactions) {
  const now = new Date();

  const currentMonth =
    `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

  const previousDate = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  );

  const previousMonth =
    `${previousDate.getFullYear()}-${String(
      previousDate.getMonth() + 1
    ).padStart(2, "0")}`;

  let currentExpense = 0;
  let previousExpense = 0;

  const categoryTotals = {};

  transactions.forEach(transaction => {
    // 수입은 분석 대상에서 제외
    if (transaction.type !== "expense") {
      return;
    }

    const amount = Number(transaction.amount);

    // 이번 달 지출
    if (transaction.date.startsWith(currentMonth)) {
      currentExpense += amount;

      const category = transaction.category;

      categoryTotals[category] =
        (categoryTotals[category] || 0) + amount;
    }

    // 지난달 지출
    if (transaction.date.startsWith(previousMonth)) {
      previousExpense += amount;
    }
  });

  // 월별 지출 표시
  document.getElementById(
    "last-month-expense"
  ).textContent = formatMoney(previousExpense);

  document.getElementById(
    "this-month-expense"
  ).textContent = formatMoney(currentExpense);

  // 지출 증감 계산
  const difference = currentExpense - previousExpense;

  const changeElement =
    document.getElementById("expense-change");

  let changeText = "";

  if (difference === 0) {
    changeText = "변화 없음";
    changeElement.style.color = "#64748b";

  } else if (previousExpense === 0) {
    changeText =
      `+${formatMoney(difference)} (비교 데이터 없음)`;

    changeElement.style.color = "#dc2626";

  } else {
    const changeRate =
      (difference / previousExpense) * 100;

    if (difference > 0) {
      changeText =
        `+${formatMoney(difference)} ` +
        `(+${changeRate.toFixed(1)}%)`;

      changeElement.style.color = "#dc2626";

    } else {
      changeText =
        `-${formatMoney(Math.abs(difference))} ` +
        `(${changeRate.toFixed(1)}%)`;

      changeElement.style.color = "#16a34a";
    }
  }

  changeElement.textContent = changeText;

  // 카테고리별 그래프 생성
  renderCategoryChart(categoryTotals);

  // 자동 분석 리포트 생성
  generateReport(
    categoryTotals,
    currentExpense,
    previousExpense
  );
}

// =========================
// 카테고리별 소비 그래프
// =========================

function renderCategoryChart(categoryTotals) {
  const canvas =
    document.getElementById("category-chart");

  const labels = Object.keys(categoryTotals);
  const values = Object.values(categoryTotals);

  // 기존 그래프 제거
  if (categoryChart) {
    categoryChart.destroy();
    categoryChart = null;
  }

  const hasData = labels.length > 0;

  categoryChart = new Chart(canvas, {
    type: "doughnut",

    data: {
      labels: hasData ? labels : ["지출 내역 없음"],

      datasets: [{
        data: hasData ? values : [1],

        backgroundColor: hasData ? [
          "#3b82f6",
          "#10b981",
          "#f59e0b",
          "#ef4444",
          "#8b5cf6",
          "#06b6d4"
        ] : ["#e2e8f0"],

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
          enabled: hasData,

          callbacks: {
            label: function(context) {
              const total = values.reduce(
                (sum, value) => sum + value,
                0
              );

              const percentage = total > 0
                ? (context.raw / total) * 100
                : 0;

              return (
                `${context.label}: ` +
                `${formatMoney(context.raw)} ` +
                `(${percentage.toFixed(1)}%)`
              );
            }
          }
        }
      }
    }
  });
}

// =========================
// 자동 소비 분석 리포트
// =========================

function generateReport(
  categoryTotals,
  currentExpense,
  previousExpense
) {
  const reportElement =
    document.getElementById("analysis-report");

  // 이번 달 지출 내역이 없는 경우
  if (currentExpense === 0) {
    reportElement.textContent =
      "이번 달 지출 내역이 없습니다. " +
      "지출을 등록하면 소비 분석 결과를 확인할 수 있습니다.";

    return;
  }

  // 지출 금액이 높은 순서대로 정렬
  const sortedCategories =
    Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1]);

  const topCategory = sortedCategories[0][0];
  const topAmount = sortedCategories[0][1];

  // 가장 많이 소비한 카테고리의 비율
  const percentage =
    (topAmount / currentExpense) * 100;

  // 10% 절감 시 예상 절약 금액
  const savingAmount =
    Math.round(topAmount * 0.1);

  let report =
    `이번 달 총 지출은 ${formatMoney(currentExpense)}입니다.\n\n`;

  report +=
    `가장 많은 지출이 발생한 카테고리는 ` +
    `${topCategory}이며, ` +
    `전체 지출의 ${percentage.toFixed(1)}%를 ` +
    `차지하고 있습니다.\n\n`;

  report +=
    `${topCategory} 지출을 10% 줄이면 ` +
    `약 ${formatMoney(savingAmount)}을 ` +
    `절약할 수 있습니다.\n\n`;

  // 지난달과 이번 달 지출 비교
  if (previousExpense === 0) {
    report +=
      "지난달 지출 데이터가 없어 " +
      "증감률을 비교할 수 없습니다.";

  } else if (currentExpense > previousExpense) {
    report +=
      `지난달보다 지출이 ` +
      `${formatMoney(currentExpense - previousExpense)} ` +
      `증가했습니다.`;

  } else if (currentExpense < previousExpense) {
    report +=
      `지난달보다 지출이 ` +
      `${formatMoney(previousExpense - currentExpense)} ` +
      `감소했습니다.`;

  } else {
    report +=
      "지난달과 이번 달의 지출 금액이 동일합니다.";
  }

  reportElement.textContent = report;
}

// =========================
// 월별 예산 조회
// =========================

async function loadBudget() {
  try {
    const currentMonth =
      getLocalDate().slice(0, 7);

    const response = await apiFetch(
      `/api/budgets/${currentMonth}`
    );

    if (!response.ok) {
      throw new Error("예산 조회 실패");
    }

    const budget = await response.json();

    monthlyBudget = Number(budget.amount);
    budgetLoaded = true;

    budgetAmountInput.value =
      monthlyBudget > 0 ? monthlyBudget : "";

    const [year, month] = currentMonth.split("-");

    document.getElementById(
      "budget-month"
    ).textContent =
      `${year}년 ${Number(month)}월`;

    updateBudgetUI();

  } catch (error) {
    console.error(error);

    budgetLoaded = false;

    updateBudgetUI();
  }
}

// =========================
// 예산 화면 갱신
// =========================

function updateBudgetUI() {

  const budgetTotal =
    document.getElementById("budget-total");

  const budgetExpense =
    document.getElementById("budget-expense");

  const budgetRemaining =
    document.getElementById("budget-remaining");

  const budgetRate =
    document.getElementById("budget-rate");

  const progressBar =
    document.getElementById("budget-progress-bar");

  const message =
    document.getElementById("budget-message");

  budgetExpense.textContent =
    formatMoney(currentMonthlyExpense);

  // 예산 조회가 완료되지 않은 경우

  if (!budgetLoaded) {

    budgetTotal.textContent = "-";
    budgetRemaining.textContent = "-";
    budgetRate.textContent = "-";

    progressBar.style.width = "0%";

    progressBar.setAttribute(
      "aria-valuenow", "0"
    );

    message.textContent =
      "예산 정보를 불러오지 못했거나 조회 중입니다.";

    message.style.color = "#64748b";

    return;
  }

  budgetTotal.textContent =
    formatMoney(monthlyBudget);

  // 예산이 설정되지 않은 경우

  if (monthlyBudget === 0) {

    budgetRemaining.textContent = "-";
    budgetRemaining.style.color = "#64748b";

    budgetRate.textContent = "미설정";
    budgetRate.style.color = "#64748b";

    progressBar.style.width = "0%";

    progressBar.setAttribute(
      "aria-valuenow", "0"
    );

    message.textContent =
      "이번 달 예산을 설정해 주세요.";

    message.style.color = "#64748b";

    return;
  }

  // 남은 예산 및 사용률 계산

  const remaining =
    monthlyBudget - currentMonthlyExpense;

  const usageRate =
    (currentMonthlyExpense / monthlyBudget) * 100;

  budgetRemaining.textContent =
    formatMoney(remaining);

  budgetRate.textContent =
    `${usageRate.toFixed(1)}%`;

  progressBar.style.width =
    `${Math.min(usageRate, 100)}%`;

  progressBar.setAttribute(
    "aria-valuenow",
    String(Math.min(usageRate, 100))
  );

  // 예산 상태에 따른 경고 표시

  let statusColor;
  let statusMessage;

  if (usageRate > 100) {

    statusColor = "#dc2626";

    statusMessage =
      `설정한 예산을 ` +
      `${formatMoney(Math.abs(remaining))} ` +
      `초과했습니다.`;

  } else if (usageRate === 100) {

    statusColor = "#dc2626";

    statusMessage =
      "설정한 예산을 모두 사용했습니다.";

  } else if (usageRate >= 80) {

    statusColor = "#f59e0b";

    statusMessage =
      "예산의 80% 이상을 사용했습니다. " +
      "지출에 주의하세요.";

  } else {

    statusColor = "#16a34a";

    statusMessage =
      "아직 예산에 여유가 있습니다.";

  }

  budgetRemaining.style.color = statusColor;
  budgetRate.style.color = statusColor;

  progressBar.style.backgroundColor =
    statusColor;

  message.textContent = statusMessage;
  message.style.color = statusColor;
}

// =========================
// 월별 예산 저장
// =========================

budgetForm.addEventListener(
  "submit",
  async (event) => {

    event.preventDefault();

    const amount =
      Number(budgetAmountInput.value);

    if (!Number.isSafeInteger(amount) || amount <= 0) {

      alert("올바른 예산 금액을 입력해 주세요.");

      return;
    }

    const currentMonth =
      getLocalDate().slice(0, 7);

    try {

      const response = await apiFetch(
        `/api/budgets/${currentMonth}`,
        {
          method: "PUT",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            amount: amount
          })
        }
      );

      if (!response.ok) {
        throw new Error("예산 저장 실패");
      }

      const result = await response.json();

      monthlyBudget = Number(result.amount);
      budgetLoaded = true;

      budgetAmountInput.value = monthlyBudget;

      updateBudgetUI();

      alert("이번 달 예산이 저장되었습니다.");

    } catch (error) {

      console.error(error);

      alert("예산 저장에 실패했습니다.");

    }
  }
);

// =========================
// 초기 실행
// =========================

typeInput.addEventListener(
  "change",
  updateCategories
);

dateInput.value = getLocalDate();

updateCategories();

// 로그아웃 버튼
const logoutButton =
  document.getElementById("logout-btn");

logoutButton.addEventListener("click", () => {

  if (confirm("로그아웃하시겠습니까?")) {
    logout();
  }

});

// 사용자 인증 및 대시보드 초기화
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

    await loadBudget();
    await loadTransactions();

  } catch (error) {

    console.error(error);

    if (getToken()) {
      alert("사용자 정보를 불러오지 못했습니다.");
      logout();
    }

  }
}

// 뒤로 가기 등으로 캐시된 화면이 복원될 때 확인
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    document.getElementById("dashboard").hidden = true;
    initializeApp();
  }
});

initializeApp();