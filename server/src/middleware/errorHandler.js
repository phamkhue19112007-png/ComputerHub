function notFound(req, res, next) {
  const error = new Error(
    "Không tìm thấy tài nguyên."
  );

  error.status = 404;

  next(error);
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const proposedStatus =
    err.status ||
    err.statusCode ||
    res.statusCode;

  const status =
    Number.isInteger(proposedStatus) &&
    proposedStatus >= 400 &&
    proposedStatus <= 599
      ? proposedStatus
      : 500;

  const isProduction =
    process.env.NODE_ENV === "production";

  if (status >= 500) {
    console.error(
      "[SERVER ERROR]",
      err
    );
  }

  const message =
    isProduction && status >= 500
      ? "Máy chủ gặp lỗi. Vui lòng thử lại."
      : err.message || "Đã xảy ra lỗi.";

  return res.status(status).json({
    success: false,
    message
  });
}

module.exports = {
  notFound,
  errorHandler
};