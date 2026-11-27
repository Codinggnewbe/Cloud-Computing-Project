const loginForm =
  document.getElementById("login-form");

const registerForm =
  document.getElementById("register-form");

const messageElement =
  document.getElementById("auth-message");

// 메시지 표시
function showMessage(message, success = false) {
  messageElement.textContent = message;

  messageElement.style.color =
    success ? "#16a34a" : "#dc2626";
}

// =========================
// 회원가입
// =========================

if (registerForm) {

  registerForm.addEventListener(
    "submit",
    async (event) => {

      event.preventDefault();

      const name =
        document.getElementById("name").value.trim();

      const email =
        document.getElementById("email").value.trim();

      const password =
        document.getElementById("password").value;

      const passwordConfirm =
        document.getElementById(
          "password-confirm"
        ).value;

      if (password !== passwordConfirm) {
        showMessage("비밀번호가 일치하지 않습니다.");
        return;
      }

      if (password.length < 8) {
        showMessage(
          "비밀번호는 8자 이상이어야 합니다."
        );

        return;
      }

      const button =
        registerForm.querySelector(
          'button[type="submit"]'
        );

      button.disabled = true;

      try {

        const response = await fetch(
          "/api/auth/register",
          {
            method: "POST",

            headers: {
              "Content-Type": "application/json"
            },

            body: JSON.stringify({
              name,
              email,
              password
            })
          }
        );

        const result = await response.json();

        if (!response.ok) {
          showMessage(result.message);
          return;
        }

        showMessage(
          "회원가입이 완료되었습니다.",
          true
        );

        alert("회원가입 성공! 로그인해주세요.");

        window.location.replace("login.html");

      } catch (error) {
        console.error(error);

        showMessage(
          "회원가입 중 오류가 발생했습니다."
        );

      } finally {
        button.disabled = false;
      }
    }
  );
}

// =========================
// 로그인
// =========================

if (loginForm) {

  loginForm.addEventListener(
    "submit",
    async (event) => {

      event.preventDefault();

      const email =
        document.getElementById("email").value.trim();

      const password =
        document.getElementById("password").value;

      const button =
        loginForm.querySelector(
          'button[type="submit"]'
        );

      button.disabled = true;

      try {

        const response = await fetch(
          "/api/auth/login",
          {
            method: "POST",

            headers: {
              "Content-Type": "application/json"
            },

            body: JSON.stringify({
              email,
              password
            })
          }
        );

        const result = await response.json();

        if (!response.ok) {
          showMessage(result.message);
          return;
        }

        // 현재 브라우저 탭에 JWT 저장
        sessionStorage.setItem(
          "emm_token",
          result.token
        );

        showMessage("로그인 성공", true);

        window.location.replace("index.html");

      } catch (error) {
        console.error(error);

        showMessage(
          "로그인 중 오류가 발생했습니다."
        );

      } finally {
        button.disabled = false;
      }
    }
  );
}