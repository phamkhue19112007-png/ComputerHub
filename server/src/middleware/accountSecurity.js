const {
  randomBytes,
  timingSafeEqual
} = require("node:crypto");

function issueAccountToken(req) {
  if (!req.session.accountCsrf) {
    req.session.accountCsrf =
      randomBytes(24).toString("hex");
  }

  return req.session.accountCsrf;
}

function requireAccountToken(req, res, next) {
  const expected =
    req.session?.accountCsrf;

  const received =
    req.body?._account_token;

  if (
    typeof expected !== "string" ||
    typeof received !== "string" ||
    !/^[a-f0-9]{48}$/.test(expected) ||
    !/^[a-f0-9]{48}$/.test(received) ||
    !timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(received)
    )
  ) {
    return res.status(403).send(
      "Phiên bảo mật không hợp lệ. Vui lòng tải lại trang."
    );
  }

  next();
}

module.exports = {
  issueAccountToken,
  requireAccountToken
};