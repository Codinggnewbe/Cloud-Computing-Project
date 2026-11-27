const jwt = require("jsonwebtoken");

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      message: "로그인이 필요합니다."
    });
  }

  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      message: "올바르지 않은 인증 정보입니다."
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"]
      }
    );

    if (
      !Number.isSafeInteger(decoded.userId) ||
      decoded.userId <= 0
    ) {
      return res.status(401).json({
        message: "올바르지 않은 사용자 정보입니다."
      });
    }

    req.user = decoded;

    next();

  } catch (error) {
    return res.status(401).json({
      message: "로그인이 만료되었거나 유효하지 않습니다."
    });
  }
}

module.exports = authenticateToken;