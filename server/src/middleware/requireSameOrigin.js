const configuredOrigin = process.env.APP_ORIGIN;

if (!configuredOrigin) {
  throw new Error(
    "Thiếu cấu hình APP_ORIGIN."
  );
}

const allowedOrigin =
  new URL(configuredOrigin).origin;

const safeMethods = new Set([
  "GET",
  "HEAD",
  "OPTIONS"
]);

function requireSameOrigin(req, res, next) {
  if (safeMethods.has(req.method)) {
    return next();
  }

  // Webhook PayOS xác minh chữ ký riêng.
  if (
    req.method === "POST" &&
    req.path === "/api/payos/webhook"
  ) {
    return next();
  }

  const origin = req.get("Origin");
  const referer = req.get("Referer");

  let requestOrigin = null;

  try {
    if (origin) {
      requestOrigin = origin;
    } else if (referer) {
      requestOrigin = new URL(referer).origin;
    }
  } catch {
    requestOrigin = null;
  }

  if (requestOrigin !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message:
        "Nguồn yêu cầu không hợp lệ."
    });
  }

  return next();
}

module.exports = requireSameOrigin;