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

function updateCategories() {
  categoryInput.replaceChildren();

  categories[typeInput.value].forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categoryInput.appendChild(option);
  });
}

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

async function loadTransactions() {
  try {
    const response = await fetch("/api/transactions");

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

  } catch (error) {
    console.error(error);
    alert("거래 내역을 불러오지 못했습니다.");
  }
}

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
    const response = await fetch("/api/transactions", {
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

async function deleteTransaction(id) {
  if (!confirm("이 거래 내역을 삭제할까요?")) {
    return;
  }

  try {
    const response = await fetch(`/api/transactions/${id}`, {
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

typeInput.addEventListener("change", updateCategories);

dateInput.value = getLocalDate();
updateCategories();
loadTransactions();
