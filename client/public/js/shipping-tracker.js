(function () {

  const tracker = document.getElementById(
    "shippingTracker"
  );

  if (!tracker) return;

  const title = document.getElementById(
    "shippingTitle"
  );

  const visual = document.getElementById(
    "shippingVisual"
  );

  const notice = document.getElementById(
    "shippingNotice"
  );

  const connection = document.getElementById(
    "shippingConnection"
  );

  const stages = visual.querySelectorAll(
    ".shipping-stage"
  );

  const statusMap = {

    pending: {
      step: 0,
      title: "Đã tiếp nhận đơn hàng",
      message:
        "Đơn hàng đang chờ cửa hàng xác nhận."
    },

    confirmed: {
      step: 1,
      title: "Đơn hàng đã được xác nhận",
      message:
        "Cửa hàng đang chuẩn bị đơn hàng để giao."
    },

    shipping: {
      step: 2,
      title: "Đơn hàng đang được vận chuyển",
      message:
        "Đơn hàng đang trên đường giao đến bạn."
    },

    completed: {
      step: 3,
      title: "Giao hàng thành công",
      message:
        "Cảm ơn bạn đã mua hàng tại ComputerHub."
    }

  };

  function renderStatus(status) {

    tracker.dataset.status = status;

    if (status === "cancelled") {

      visual.hidden = true;

      title.textContent = "Đơn hàng đã bị hủy";

      notice.textContent =
        "Đơn hàng không còn được vận chuyển.";

      return;
    }

    const current = statusMap[status];

    if (!current) {

      visual.hidden = true;

      title.textContent =
        "Trạng thái đơn hàng chưa xác định";

      notice.textContent =
        "Vui lòng liên hệ cửa hàng.";

      return;
    }

    visual.hidden = false;

    visual.dataset.step = String(current.step);

    title.textContent = current.title;

    notice.textContent = current.message;

    stages.forEach((stage, index) => {

      stage.classList.toggle(
        "active",
        index <= current.step
      );

      if (index === current.step) {

        stage.setAttribute(
          "aria-current",
          "step"
        );

      } else {

        stage.removeAttribute("aria-current");

      }

    });

  }

  renderStatus(tracker.dataset.status);

  const orderId = tracker.dataset.orderId;

  const api =
    "/orders/" +
    encodeURIComponent(orderId) +
    "/tracking?state=1";

  let timer = null;
  let stopped = false;

  async function refreshStatus() {

    if (stopped) return;

    try {

      const response = await fetch(api, {
        credentials: "same-origin",
        cache: "no-store"
      });

      if (
        response.redirected ||
        [401, 403, 404].includes(response.status)
      ) {

        stopped = true;

        connection.textContent =
          "Phiên đăng nhập hoặc quyền truy cập đã thay đổi. Vui lòng tải lại trang.";

        return;
      }

      if (!response.ok) {
        throw new Error("Không tải được trạng thái.");
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error("Dữ liệu không hợp lệ.");
      }

      if (data.status !== tracker.dataset.status) {

        renderStatus(data.status);

      }

      connection.textContent =
        "Đã cập nhật trạng thái từ hệ thống.";

    } catch (error) {

      connection.textContent =
        "Tạm mất kết nối. Hệ thống sẽ thử lại.";

    } finally {

      if (!stopped) {
        timer = setTimeout(refreshStatus, 5000);
      }

    }

  }

  timer = setTimeout(refreshStatus, 5000);

  window.addEventListener("pagehide", () => {

    stopped = true;

    clearTimeout(timer);

  });

})();