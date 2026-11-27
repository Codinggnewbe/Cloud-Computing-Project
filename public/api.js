// JWT 조회
function getToken() {
  return sessionStorage.getItem("emm_token");
}

// 로그아웃
function logout() {
  sessionStorage.removeItem("emm_token");

  window.location.replace("login.html");
}

// 인증이 포함된 API 요청
async function apiFetch(url, options = {}) {

  const token = getToken();

  if (!token) {
    logout();

    throw new Error("로그인이 필요합니다.");
  }

  const headers = new Headers(
    options.headers || {}
  );

  headers.set(
    "Authorization",
    `Bearer ${token}`
  );

  const response = await fetch(url, {
    ...options,
    headers
  });

  if (response.status === 401) {
    logout();

    throw new Error("로그인이 만료되었습니다.");
  }

  return response;
}

// 현재 로그인한 사용자 조회
async function getCurrentUser() {

  const response = await apiFetch(
    "/api/auth/me"
  );

  if (!response.ok) {
    throw new Error(
      "사용자 정보를 불러오지 못했습니다."
    );
  }

  return response.json();
}