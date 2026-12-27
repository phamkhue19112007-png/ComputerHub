const CART_KEY = 'computerhub_cart_v2';
const THEME_KEY = 'computerhub_theme';
const POINT_VALUE_VND = 1000;
const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.content || '';
let checkoutDiscount = null;
let checkoutStep = 1;

let checkoutQuote = null;
let checkoutRenderVersion = 0;
let discountCheckVersion = 0;

let checkoutAvailablePoints = 0;
let checkoutDebtPoints = 0;

let serverCartItems = [];


const fmt = n => new Intl.NumberFormat('vi-VN').format(Number(n || 0)) + 'đ';
const cart = () => {
  try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); }
  catch { return []; }
};
const saveCart = items => {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  updateCartCount();
};

function showToast(message, type = 'success') {
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
 
  
const symbolEl = document.createElement('span');
symbolEl.textContent = type === 'error' ? '⚠' : '✓';

const messageEl = document.createElement('div');
messageEl.textContent = String(message ?? '');

toast.append(symbolEl, messageEl);

 
  stack.appendChild(toast);
  const closeBtn = document.createElement('button');

closeBtn.type = 'button';
closeBtn.className = 'flash-close';
closeBtn.setAttribute('aria-label', 'Đóng thông báo');
closeBtn.textContent = '×';

toast.appendChild(closeBtn);

function dismiss() {
  clearTimeout(timer);
  window.removeEventListener('pagehide', dismiss);
  toast.remove();
}

const timer = setTimeout(dismiss, 3300);

closeBtn.addEventListener('click', dismiss);

window.addEventListener('pagehide', dismiss);
}




async function updateCartCount() {
  const el = document.getElementById('cartCount');

  if (!el) return;

  try {
    const response = await fetch('/api/cart');
    const result = await response.json();

    if (!response.ok) {
      el.textContent = '0';
      return;
    }

    el.textContent = result.data.itemCount ?? 0;

  } catch (error) {
    console.error('Lỗi tải số lượng giỏ hàng:', error);
    el.textContent = '0';
  }
}





 
async function addToCart(productId, productName, image = '') {
  const select = document.getElementById('variant');
  const qtyInput = document.getElementById('qty');

  if (!select) return;

  const variantId = select.value;
 if (
  !qtyInput ||
  qtyInput.disabled ||
  !qtyInput.reportValidity()
) {
  return;
}

const quantity = qtyInput.valueAsNumber;

  try {
    const response = await fetch('/api/cart/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        productId: productId,
        variantId: variantId,
        quantity: quantity
      })
    });

    const data = await response.json();

    if (!response.ok) {
      showToast(data.message || 'Không thể thêm sản phẩm.', 'error');
      return;
    }

    showToast('Đã thêm ' + productName + ' vào giỏ hàng.');
    updateCartCount();

  } catch (error) {
    console.error(error);
    showToast('Có lỗi khi kết nối máy chủ.', 'error');
  }
}



async function removeCart(index) {
  const item = serverCartItems[index];

  if (!item || !item.productId) { //phu dinh
    showToast('Không tìm thấy sản phẩm.', 'error');
    return;
  }

  const confirmed = window.confirm(
    'Bạn có chắc muốn xóa sản phẩm này khỏi giỏ hàng?'
  );

  if (!confirmed) return;

  try {
    const response = await fetch('/api/cart/items', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        productId: item.productId,
        variantId: item.variantId
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Không thể xóa sản phẩm.');
    }

    await renderCart();
    await updateCartCount();

    showToast('Đã xóa sản phẩm khỏi giỏ hàng.');

  } catch (error) {
    console.error(error);
    showToast(error.message, 'error');
  }
}




async function changeQty(index, value) {
  const item = serverCartItems[index];

  if (!item || !item.productId) {
    showToast('Không tìm thấy sản phẩm.', 'error');
    return;
  }

  const quantity = Number(value);

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    showToast('Số lượng phải từ 1 đến 99.', 'error');
    await renderCart();
    return;
  }

  try {
    const response = await fetch('/api/cart/items', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        productId: item.productId,
        variantId: item.variantId,
        quantity: quantity
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Không thể cập nhật số lượng.');
    }

    await renderCart();
    await updateCartCount();

    showToast('Đã cập nhật số lượng.');

  } catch (error) {
    console.error(error);
    showToast(error.message, 'error');
    await renderCart();
  }
}



function cartTotals(items) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  const tax = Math.round(subtotal * 0.08);
  const shipping = subtotal >= 20000000 || subtotal === 0 ? 0 : 50000;
  
  const discount =
  checkoutDiscount?.subtotal === subtotal
    ? checkoutDiscount.amount
    : 0;
  
  
  
 
const pointsInput = document.getElementById('loyaltyPointsInput');

const maxByOrder = Math.floor(
  Math.max(0, subtotal - discount) * 0.20 / POINT_VALUE_VND
);

const allowedPoints = checkoutDebtPoints > 0
  ? 0
  : Math.min(checkoutAvailablePoints, maxByOrder);

const requestedPoints = Math.max(
  0,
  Math.floor(Number(pointsInput?.value || 0))
);

const pointsUsed = Math.min(requestedPoints, allowedPoints);



if (pointsInput) {
  pointsInput.max = String(allowedPoints);

  const overLimit = requestedPoints > allowedPoints;

  pointsInput.setCustomValidity(
    overLimit
      ? `Đơn hàng này chỉ được dùng tối đa ${allowedPoints} điểm.`
      : ''
  );

  const message = document.getElementById(
    'availableLoyaltyPoints'
  );

  if (message) {
    message.textContent =
      `Bạn có ${checkoutAvailablePoints} điểm. ` +
      `Đơn này được dùng tối đa ${allowedPoints} điểm.` +
      (checkoutDebtPoints > 0
        ? ` Bạn còn ${checkoutDebtPoints} điểm cần thu hồi.`
        : '') +
      (overLimit
        ? ' Số điểm vừa nhập vượt giới hạn, vui lòng giảm xuống.'
        : '');
  }
}



const pointsValue = pointsUsed * POINT_VALUE_VND;


 
 
  const total = Math.max(0, subtotal + tax + shipping - discount - pointsValue);
  return { subtotal, tax, shipping, discount, pointsUsed, pointsValue, total };
}




async function renderCart() {


const root = document.getElementById('cartPage');
if (!root) return;

let items = [];

try {
  const response = await fetch('/api/cart');
  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Không tải được giỏ hàng.');
  }

  serverCartItems = result.data.items;

  items = result.data.items.map(item => ({
    product_name: item.name,
    variant_name: item.variantName,
    image: item.image,
    price: item.unitPrice,
    quantity: item.quantity
  }));

} catch (error) {
  console.error(error);
  root.textContent = 'Không thể tải giỏ hàng. Vui lòng thử lại.';
  return;
}


  if (!items.length) {
    
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">🛒</div><h3>Giỏ hàng đang trống</h3><p>Chọn một sản phẩm và phiên bản phù hợp để bắt đầu.</p><a class="btn" href="/products">Khám phá sản phẩm</a></div>`;
    const actions = document.querySelector('.cart-actions');
    if (actions) actions.style.display = 'none';
    return;
  }
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const tax = Math.round(subtotal * 0.08);
  const shipping = subtotal >= 20000000 ? 0 : 50000;
  root.innerHTML = `
    <div class="cart-layout">
      <section class="cart-list">
        ${items.map((item, index) => `
          <article class="cart-item">
            <img class="cart-thumb" src="${item.image || '/images/products/placeholder-1.svg'}" alt="${escapeHtml(item.product_name)}">
            <div>
              <h3>${escapeHtml(item.product_name)}</h3>
              <div class="cart-item-meta">${escapeHtml(item.variant_name)}</div>
              <div class="cart-item-actions">
                <input aria-label="Số lượng" type="number" min="1" max="99" value="${item.quantity}" onchange="changeQty(${index},this.value)">
                <button class="danger" type="button" onclick="removeCart(${index})">Xóa</button>
              </div>
            </div>
            <div class="cart-price"><div>${fmt(item.price * item.quantity)}</div><small class="muted">${fmt(item.price)} / sản phẩm</small></div>
          </article>`).join('')}
      </section>
      <aside class="panel cart-summary">
        <h2>Tóm tắt đơn hàng</h2>
        <div class="summary-line"><span>Tạm tính</span><b>${fmt(subtotal)}</b></div>
        <div class="summary-line"><span>Thuế 8%</span><b>${fmt(tax)}</b></div>
        <div class="summary-line"><span>Vận chuyển</span><b>${shipping ? fmt(shipping) : 'Miễn phí'}</b></div>
        <div class="summary-line total"><span>Tổng dự kiến</span><b>${fmt(subtotal + tax + shipping)}</b></div>
        <p class="summary-note">Miễn phí vận chuyển cho đơn hàng từ 20.000.000đ.</p>
        <a class="btn" style="width:100%;margin-top:14px" href="/checkout">Tiến hành thanh toán →</a>
      </aside>
    </div>`;
}







async function checkDiscount() {
  const input = document.getElementById('discount');
  const message = document.getElementById('discountMsg');

  if (!input || !message) return;

  const version = ++discountCheckVersion;

checkoutDiscount = null;
checkoutQuote = null;

  const code = input.value.trim().toUpperCase();

  if (!/^[A-Z0-9]{5,20}$/.test(code)) {
    message.textContent =
      'Mã phải có từ 5–20 ký tự chữ và số.';

    renderCheckout();
    return;
  }

  try {
    // Lấy giỏ hàng hiện tại từ backend
    const cartResponse = await fetch('/api/cart');
    const cartData = await cartResponse.json();

    if (!cartResponse.ok || !cartData.success) {
      throw new Error('Không đọc được giỏ hàng.');
    }

    const subtotal = (cartData.data.items || []).reduce(
      (sum, item) =>
        sum +
        Number(item.unitPrice) * Number(item.quantity),
      0
    );

    // Gửi mã và tạm tính để xem trước
    const response = await fetch('/api/discount', {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken()
      },

      body: JSON.stringify({
        code,
        subtotal
      })
    });

    const data = await response.json();

    if (
  version !== discountCheckVersion ||
  input.value.trim().toUpperCase() !== code
) {
  return;
}

    if (!response.ok) {
      throw new Error(
        data.message || 'Không thể kiểm tra mã.'
      );
    }

    if (data.valid) {
      checkoutDiscount = {
        code,
        subtotal,
        amount: Number(data.amount)
      };
    }

    message.textContent = data.message;

    message.style.color = data.valid
      ? 'var(--success)'
      : 'var(--danger)';

  } catch (error) {
    if (version !== discountCheckVersion) return;
    message.textContent = error.message;
    message.style.color = 'var(--danger)';
  }

  await renderCheckout();
}







async function loadCheckoutLoyalty() {
  const input = document.getElementById('loyaltyPointsInput');
  const message = document.getElementById('availableLoyaltyPoints');

  if (!input || !message) return;

  try {
    const response = await fetch('/api/orders/my/loyalty');

    if (!response.ok) {
      throw new Error('Không thể đọc số dư điểm.');
    }

    const data = await response.json();

    checkoutAvailablePoints = Number(data.points || 0);
    checkoutDebtPoints = Number(data.debtPoints || 0);

    message.textContent =
      `Bạn có ${checkoutAvailablePoints} điểm thành viên.` +
      (checkoutDebtPoints > 0
        ? ` Còn ${checkoutDebtPoints} điểm cần thu hồi.`
        : '');

    input.disabled =
      checkoutAvailablePoints <= 0 || checkoutDebtPoints > 0;

  } catch (error) {
    input.disabled = true;
    checkoutAvailablePoints = 0;
    checkoutDebtPoints = 0;
    message.textContent = 'Không thể tải điểm thành viên.';
  }

  renderCheckout();
}




async function renderCheckout() {
  const root = document.getElementById('checkoutSummary');

  if (!root || !document.getElementById('checkoutForm')) {
  return;
}

const version = ++checkoutRenderVersion;
checkoutQuote = null;

  let items = [];

  try {
    const response = await fetch('/api/cart');
    const result = await response.json();

    if (
  version !== checkoutRenderVersion ||
  !document.getElementById('checkoutForm')
) {
  return;
}

    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Không tải được giỏ hàng.');
    }

    items = result.data.items.map(item => ({
      product_name: item.name,
      variant_name: item.variantName,
      price: item.unitPrice,
      quantity: item.quantity
    }));

  } catch (error) {
    console.error(error);
    root.textContent = 'Không thể tải thông tin giỏ hàng.';
    return;
  }

const subtotal = items.reduce(
  (sum, item) => sum + item.price * item.quantity,
  0
);

if (
  checkoutDiscount &&
  checkoutDiscount.subtotal !== subtotal
) {
  checkoutDiscount = null;

  const message = document.getElementById('discountMsg');

  if (message) {
    message.textContent =
      'Giỏ hàng đã thay đổi. Hãy kiểm tra lại mã.';
  }
}


  const totals = cartTotals(items);



checkoutQuote = totals;

  if (!items.length) {
    checkoutQuote = totals;
    root.innerHTML = '<div class="empty-state"><div class="empty-icon">🛒</div><h3>Chưa có sản phẩm</h3><p>Quay lại cửa hàng để thêm sản phẩm trước khi thanh toán.</p><a class="btn" href="/products">Xem sản phẩm</a></div>';
    return;
  }
  root.innerHTML = `
    ${items.map(item => `<div class="summary-line"><span>${escapeHtml(item.product_name)} × ${item.quantity}</span><b>${fmt(item.price * item.quantity)}</b></div>`).join('')}
    <div class="summary-line"><span>Tạm tính</span><b>${fmt(totals.subtotal)}</b></div>
    <div class="summary-line"><span>Thuế 8%</span><b>${fmt(totals.tax)}</b></div>
    <div class="summary-line"><span>Vận chuyển</span><b>${totals.shipping ? fmt(totals.shipping) : 'Miễn phí'}</b></div>
    ${totals.discount ? `<div class="summary-line"><span>Giảm giá (${checkoutDiscount?.code || ''})</span><b>−${fmt(totals.discount)}</b></div>` : ''}
    ${totals.pointsValue ? `<div class="summary-line"><span>${totals.pointsUsed} điểm thành viên</span><b>−${fmt(totals.pointsValue)}</b></div>` : ''}
    <div class="summary-line total"><span>Thanh toán</span><b>${fmt(totals.total)}</b></div>
    <p class="summary-note">100 điểm tương đương 100.000đ. Điểm thưởng được cộng khi đơn hàng đã hoàn tất và thanh toán..</p>`;
}

function setCheckoutStep(step) {
  checkoutStep = Math.max(1, Math.min(3, step));
  document.querySelectorAll('.checkout-step').forEach(el => el.classList.toggle('active', Number(el.dataset.step) === checkoutStep));
  document.querySelectorAll('.step-dot').forEach(el => el.classList.toggle('active', Number(el.dataset.step) === checkoutStep));
  const active = document.querySelector(`.checkout-step[data-step="${checkoutStep}"]`);
  if (active && window.innerWidth < 821) active.scrollIntoView({ behavior: 'smooth', block: 'start' });
}




function validateStep(step) {
  const section = document.querySelector(
    `.checkout-step[data-step="${step}"]`
  );

  if (!section) return false;

  if (step === 2) {
    const code = document
      .getElementById('discount')
      .value.trim().toUpperCase();

    const input = document
      .getElementById('loyaltyPointsInput');

    const points = Number(input?.value || 0);

    if (code && checkoutDiscount?.code !== code) {
      setCheckoutStep(2);

      showToast(
        'Hãy kiểm tra mã giảm giá hoặc xóa mã.',
        'error'
      );

      return false;
    }

    if (
      !Number.isSafeInteger(points) ||
      points < 0 ||
      (
        input &&
        !input.disabled &&
        !input.checkValidity()
      ) ||
      (input?.disabled && points !== 0)
    ) {
      setCheckoutStep(2);

      showToast(
        'Số điểm thành viên không hợp lệ.',
        'error'
      );

      return false;
    }

    if (
      !checkoutQuote ||
      checkoutQuote.pointsUsed !== points
    ) {
      showToast(
        'Đang cập nhật tổng tiền hoặc giỏ hàng trống. Hãy thử lại.',
        'error'
      );

      return false;
    }
  }

  const fields = section.querySelectorAll(
    'input[required],textarea[required],select[required]'
  );

  for (const field of fields) {
    if (!field.reportValidity()) {
      return false;
    }
  }

  return true;
}










function useSavedAddress(button) {
  const form = document.getElementById('checkoutForm');

  if (!form) return;

  const values = {
    full_name: button.dataset.name || '',
    phone: button.dataset.phone || '',
    address: button.dataset.address || '',
    province: button.dataset.province || ''
  };

  for (const [name, value] of Object.entries(values)) {
    const input = form.elements.namedItem(name);

    if (input) {
      input.value = value;
    }
  }

  document.querySelectorAll('.saved-address-btn')
    .forEach(item => {
      item.classList.remove('active');
    });

  button.classList.add('active');

  showToast('Đã điền địa chỉ đã lưu.');
}







function updateVariantUI() {
  const select = document.getElementById('variant');
  if (!select) return;

  const option = select.options[select.selectedIndex];

  if (!option) return;

  const variantNameEl =
  document.getElementById("selectedVariantName");

const variantSkuEl =
  document.getElementById("selectedVariantSku");

if (variantNameEl) {
  variantNameEl.textContent =
    option.dataset.name || "Bản gốc";
}

if (variantSkuEl) {
  variantSkuEl.textContent =
    option.dataset.sku || "N/A";
}

  const price = Number(option.dataset.price || 0);
  const stock = Number(option.dataset.stock || 0);
  const priceEl = document.getElementById('detailPrice');
  const stockEl = document.getElementById('variantStock');
  const qty = document.getElementById('qty');
  if (priceEl) priceEl.textContent = fmt(price);
  if (stockEl) {
    stockEl.textContent = stock > 0 ? `Còn ${stock} sản phẩm` : 'Tạm hết hàng';
    stockEl.style.color = stock > 0 ? 'var(--success)' : 'var(--danger)';
  }
 if (qty) {
  qty.required = true;
  qty.disabled = stock <= 0;

  qty.max = String(
    Math.max(1, Math.min(stock, 99))
  );

  const n = qty.valueAsNumber;

  const valid =
    Number.isInteger(n) && n >= 1;

  qty.value = qty.disabled
    ? ''
    : String(valid ? Math.min(n, stock, 99) : 1);
}
  const addButton = document.getElementById('addToCartBtn');
  if (addButton) addButton.disabled = stock <= 0;



  const mainImage = document.querySelector(
    '.gallery-card .main-img'
  );

  const thumbs = document.querySelector(
    '.gallery-card .thumbs'
  );

  if (!mainImage || !thumbs) return;



  function readImages(value) {
  try {
    const parsed = JSON.parse(value || "[]");

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      src =>
        typeof src === "string" &&
        src.trim().length > 0
    ).map(src => src.trim());

  } catch {
    return [];
  }
}

const variantImages =
  readImages(option.dataset.images);

const baseImages =
  readImages(select.dataset.baseImages);

const isBase =
  option.dataset.isBase === "true";

const placeholder =
  "/images/products/placeholder-1.svg";

const images = isBase
  ? baseImages
  : variantImages.length
    ? variantImages
    : baseImages;

if (!images.length) {
  images.push(placeholder);
}

const imageNotice =
  document.getElementById("variantImageNotice");

if (imageNotice) {

  imageNotice.textContent =
    !isBase && !variantImages.length
      ? "Phiên bản chưa có ảnh riêng. Đang hiển thị ảnh sản phẩm gốc nếu có."
      : "";

}


  mainImage.src = images[0];

  mainImage.alt =
  option.dataset.name || "Ảnh sản phẩm";

mainImage.onerror = function () {

  this.onerror = null;

  this.src =
    "/images/products/placeholder-1.svg";

};

if (addButton) {

  addButton.dataset.productImage =
    images[0];

}

  thumbs.replaceChildren();

  images.forEach((src, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className =
      index === 0 ? 'thumb active' : 'thumb';

    const img = document.createElement('img');
    img.src = src;
    img.alt = `Ảnh ${index + 1} của sản phẩm`;

    button.appendChild(img);
    thumbs.appendChild(button);
  });



}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  document.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}


function initCsrfForms() {
  const token = csrfToken();
  if (!token) return;
  document.querySelectorAll('form[method="post"],form[method="POST"]').forEach(form => {
    if (form.querySelector('input[name="_csrf"]')) return;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = '_csrf';
    input.value = token;
    form.appendChild(input);
  });
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  setTheme(saved || 'light');
  document.getElementById('themeToggle')?.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[ch]));
}



function initGallery() {
  const gallery = document.querySelector('.gallery-card');
  const thumbs = gallery?.querySelector('.thumbs');

  if (!gallery || !thumbs) return;

  thumbs.addEventListener('click', event => {
    const button = event.target.closest('button.thumb');

    if (!button || !thumbs.contains(button)) return;

    const image = button.querySelector('img');
    const main = gallery.querySelector('.main-img');

    if (image && main) {
      main.src = image.src;
    }

    thumbs.querySelectorAll('.thumb').forEach(item => {
      item.classList.remove('active');
    });

    button.classList.add('active');
  });
}




function initMobileNav() {
  const toggle = document.getElementById('mobileNavToggle');
  const nav = document.getElementById('siteNav');
  toggle?.addEventListener('click', () => {
    const open = nav?.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });



    if (toggle && nav) {

    function closeMenu() {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }

    document.addEventListener('click', e => {
      if (
        !nav.contains(e.target) &&
        !toggle.contains(e.target)
      ) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', e => {

      if (
        e.key !== 'Escape' ||
        !nav.classList.contains('open')
      ) return;

      if (nav.querySelector('details[open]')) return;

      closeMenu();
      toggle.focus();

    });

  }



  const filterToggle =
  document.getElementById("filterToggle");

const catalogFilter =
  document.getElementById("catalogFilter");

if (filterToggle && catalogFilter) {
  filterToggle.addEventListener("click", () => {
    const isOpen =
      catalogFilter.classList.toggle("open");

    filterToggle.setAttribute(
      "aria-expanded",
      String(isOpen)
    );

    filterToggle.textContent = isOpen
      ? "Đóng bộ lọc"
      : "Bộ lọc sản phẩm";
  });
}


}

function initPasswordToggles() {
  document.querySelectorAll('[data-password-toggle]').forEach(button => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      button.textContent = showing ? '👁' : '🙈';
      button.setAttribute('aria-label', showing ? 'Hiện mật khẩu' : 'Ẩn mật khẩu');
    });
  });
}

function initReveal() {
  const nodes = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) return nodes.forEach(x => x.classList.add('visible'));
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
  }), { threshold: .08 });
  nodes.forEach(node => observer.observe(node));
}

const checkoutForm = document.getElementById('checkoutForm');
if (checkoutForm) {


document.querySelectorAll('.saved-address-btn')
  .forEach(button => {

    button.addEventListener('click', () => {
      useSavedAddress(button);
    });

    if (button.dataset.default === 'true') {
      button.classList.add('active');
    }

  });

const paymentMethodInput = checkoutForm.querySelector(
  '[name="payment_method"]'
);

const bankQrPanel = document.getElementById('bankQrPanel');

function updatePaymentMethodUI() {
  if (!paymentMethodInput || !bankQrPanel) return;

  const isBankTransfer =
    paymentMethodInput.value === 'Bank Transfer';

  bankQrPanel.hidden = !isBankTransfer;
}

paymentMethodInput?.addEventListener(
  'change',
  updatePaymentMethodUI
);

updatePaymentMethodUI();





 checkoutForm.addEventListener('submit', event => {
    event.preventDefault();
});

checkoutForm.addEventListener('keydown', event => {
    if (
        event.key !== 'Enter' ||
        event.isComposing ||
        event.target.tagName !== 'INPUT'
    ) return;

    event.preventDefault();

    if (event.target.id === 'discount' && !event.repeat) {
        checkDiscount();
    }
});

const confirmOrderBtn =
    document.getElementById('confirmOrderBtn');

confirmOrderBtn.addEventListener('click', async () => {

    if (checkoutStep !== 3 || confirmOrderBtn.disabled) {
        return;
    }

  if (!validateStep(2) || !validateStep(3)) return;

   if (!window.confirm(
  `Xác nhận đặt hàng với tổng tiền ${fmt(checkoutQuote.total)}?`
)) {
  return;
}



const payload = Object.fromEntries(
  new FormData(checkoutForm).entries()
);
payload.confirmed = true;
payload.expected_total = checkoutQuote.total;

let checkoutRequestId = sessionStorage.getItem(
  'computerhub_checkout_request_id'
);

if (!checkoutRequestId) {
  checkoutRequestId = crypto.randomUUID();

  sessionStorage.setItem(
    'computerhub_checkout_request_id',
    checkoutRequestId
  );
}

payload.checkoutRequestId = checkoutRequestId;

payload.discount_code = checkoutDiscount?.code || '';

payload.discount_expected_amount =
  checkoutDiscount?.amount ?? 0;

payload.points_used = Number(
  document.getElementById('loyaltyPointsInput')?.value || 0
);




   const submit = confirmOrderBtn;


    if (submit) { submit.disabled = true; submit.textContent = 'Đang tạo đơn hàng...'; }
    try {

      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
        body: JSON.stringify(payload)
      });



      const data = await response.json();
     

      
if (!response.ok || !data.success) {
  throw new Error(
    data.message || data.error || 'Không thể đặt hàng.'
  );
}

// Xóa mã yêu cầu sau khi đặt hàng thành công
sessionStorage.removeItem(
  'computerhub_checkout_request_id'
);

// Cập nhật số lượng giỏ hàng
await updateCartCount();


if (payload.payment_method === 'Bank Transfer') {
  window.location.assign(
    `/payment/${encodeURIComponent(data.order_number)}`
  );
  return;
}


// Tạo thông báo thành công
const successBox = document.createElement('div');
successBox.className = 'panel';

const title = document.createElement('h2');
title.textContent = 'Đặt hàng thành công!';

const info = document.createElement('p');
info.textContent = 'Mã đơn hàng: ' + data.order_number;

const link = document.createElement('a');
link.href = '/products';
link.className = 'btn';
link.textContent = 'Tiếp tục mua sắm';

const trackingLink =
  document.createElement("a");

trackingLink.className =
  "btn secondary";

trackingLink.href =
  "/orders/" +
  encodeURIComponent(data.order_number) +
  "/tracking";

trackingLink.textContent =
  "Theo dõi đơn hàng";

successBox.append(
  title,
  info,
  trackingLink,
  link
);

// Thay form thanh toán bằng thông báo
checkoutForm.replaceWith(successBox);



if (payload.payment_method === 'Bank Transfer') {
  title.textContent = 'Đã tạo đơn — Chờ thanh toán';

  const qrArea = document.createElement('div');
  qrArea.style.marginTop = '20px';
  qrArea.textContent = 'Đang kiểm tra thanh toán QR...';

  successBox.insertBefore(qrArea, link);

  try {
    const statusResponse = await fetch('/api/payos/status');
    if (!statusResponse.ok) {
      throw new Error('Không kiểm tra được cấu hình payOS.');
    }

    const status = await statusResponse.json();

    if (!status.ready) {
      qrArea.textContent =
        'Đơn hàng đã được lưu. Thanh toán QR chưa khả dụng ' +
        'vì cửa hàng chưa hoàn tất cấu hình payOS.';
    } else {
      const response = await fetch(
        `/api/payos/${encodeURIComponent(data.order_number)}/qr`,
        {
          method: 'POST',
          headers: { 'X-CSRF-Token': csrfToken() },
          credentials: 'same-origin'
        }
      );

      const payment = await response.json();

      if (!response.ok || !payment.success) {
        throw new Error(
          payment.message || 'Không thể tạo QR.'
        );
      }

      const qrImg = document.createElement('img');
      qrImg.src = payment.qrImage;
      qrImg.alt = 'Mã QR chuyển khoản ngân hàng';
      qrImg.width = 260;

      const details = document.createElement('p');
      details.textContent =
        `Người nhận: ${payment.accountName || ''} — ` +
        `Số tài khoản: ${payment.accountNumber || ''} — ` +
        `Số tiền: ${Number(payment.amount).toLocaleString('vi-VN')}đ`;

      const payLink = document.createElement('a');
      payLink.href = payment.checkoutUrl;
      payLink.textContent = 'Mở trang thanh toán payOS';
      payLink.target = '_blank';
      payLink.rel = 'noopener noreferrer';

      const pending = document.createElement('p');
      pending.textContent = 'Đang chờ xác nhận thanh toán.';

      qrArea.replaceChildren(
        qrImg,
        details,
        payLink,
        pending
      );
    }
  } catch (error) {
    qrArea.textContent =
      `Đơn đã được lưu nhưng chưa thể hiển thị QR: ${error.message}`;
  }
}



const summary = document.getElementById('checkoutSummary');

if (summary) {
  summary.textContent = 'Đơn hàng đã được ghi nhận.';
}

  
  
    } catch (error) {



      showToast(error.message, 'error');
      if (submit) { submit.disabled = false; submit.textContent = 'Xác nhận đặt hàng'; }
    }
  });
  document.querySelectorAll('.checkout-next').forEach(button => button.addEventListener('click', () => {
    const from = Number(button.dataset.from || checkoutStep);
    if (validateStep(from)) setCheckoutStep(from + 1);
  }));
  document.querySelectorAll('.checkout-prev').forEach(button => button.addEventListener('click', () => setCheckoutStep(Number(button.dataset.to || checkoutStep - 1))));
  document.querySelector('[name="points_used"]')?.addEventListener('input', renderCheckout);




document.getElementById('discount')?.addEventListener(
  'input',
  () => {
    discountCheckVersion++;
    checkoutDiscount = null;




    const message = document.getElementById('discountMsg');

    if (message) {
      message.textContent = 'Nhấn Kiểm tra mã để áp dụng.';
    }

    renderCheckout();
  }
);


}


if (window.productRoom && window.io) {
  const socket = io({
    transports: ["websocket"]
  });

  socket.on("connect", () => {
    socket.emit(
      "product:join",
      window.productRoom
    );
  });

  function notifyReviewChanged() {
    const notice =
      document.getElementById("reviewRefreshNotice");

    if (notice) {
      notice.hidden = false;
    }
  }

  socket.on("review:new", notifyReviewChanged);

  socket.on("review:updated", notifyReviewChanged);
}


document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initCsrfForms();
  initMobileNav();
  initHeaderDropdowns();
  initPasswordToggles();
  initGallery();
  initReveal();
  updateCartCount();
  renderCart();
  renderCheckout();
  loadCheckoutLoyalty();
  updateVariantUI();

  document
  .getElementById("variant")
  ?.addEventListener("change", updateVariantUI);

const addBtn = document.getElementById('addToCartBtn');

addBtn?.addEventListener('click', () => {
  addToCart(
    addBtn.dataset.productId,
    addBtn.dataset.productName,
    addBtn.dataset.productImage
  );
});


  document.getElementById('variant')?.addEventListener('change', updateVariantUI);
  document.querySelectorAll('.saved-address-btn[data-default="true"]').forEach(button => button.classList.add('active'));
  setCheckoutStep(1);
});




function initHeaderDropdowns() {
  const dropdowns = [
    ...document.querySelectorAll(
      ".site-header details.nav-dropdown"
    )
  ];

  dropdowns.forEach((dropdown) => {
    dropdown.addEventListener("toggle", () => {
      if (!dropdown.open) return;

      dropdowns.forEach((other) => {
        if (other !== dropdown) {
          other.open = false;
        }
      });
    });
  });

  document.addEventListener("click", (event) => {
    dropdowns.forEach((dropdown) => {
      if (!dropdown.contains(event.target)) {
        dropdown.open = false;
      }
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    const active = dropdowns.find(
      (dropdown) => dropdown.open
    );

    if (active) {
      active.open = false;
      active.querySelector("summary")?.focus();
    }
  });
}




// COMPUTERHUB - Flash Notification

(function () {

  function initFlashNotifications() {

    const notifications =
      document.querySelectorAll(
        ".dismissible-flash"
      );

    notifications.forEach((notification) => {

      const closeButton =
        notification.querySelector(
          ".flash-close"
        );

      let timer;

      function dismiss() {

        clearTimeout(timer);

        notification.classList.add(
          "flash-leaving"
        );

        setTimeout(() => {

          notification.remove();

        }, 220);

      }

      function startTimer() {

        clearTimeout(timer);

        timer = setTimeout(dismiss, 5000);

      }

      closeButton?.addEventListener(
        "click",
        dismiss
      );

      notification.addEventListener(
        "mouseenter",
        () => clearTimeout(timer)
      );

      notification.addEventListener(
        "mouseleave",
        startTimer
      );

      notification.addEventListener(
        "focusin",
        () => clearTimeout(timer)
      );

      notification.addEventListener(
        "focusout",
        startTimer
      );

      startTimer();

    });

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      initFlashNotifications
    );

  } else {

    initFlashNotifications();

  }

})();

