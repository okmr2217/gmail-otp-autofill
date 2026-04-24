// content_script.js - ターゲットサイトのOTPフォームに自動入力する

// OTP入力欄として認識するセレクタ（優先度順）
const OTP_SELECTORS = [
  'input[autocomplete="one-time-code"]',
  'input[name="otp"]',
  'input[name="code"]',
  'input[name="token"]',
  'input[name="verification_code"]',
  'input[name="verificationCode"]',
  'input[id="otp"]',
  'input[id="code"]',
  'input[id="token"]',
  'input[placeholder*="コード"]',
  'input[placeholder*="認証"]',
  'input[placeholder*="code" i]',
  'input[placeholder*="otp" i]',
  'input[placeholder*="verification" i]',
  'input[type="tel"][maxlength="6"]',
  'input[type="number"][maxlength="6"]',
  'input[type="text"][maxlength="6"]',
];

// OTP入力欄を探して値をセット
function autofillOTP(code) {
  for (const selector of OTP_SELECTORS) {
    const input = document.querySelector(selector);
    if (input && isVisible(input)) {
      fillInput(input, code);
      showToast(`OTPを自動入力しました: ${code}`);
      return true;
    }
  }

  // セレクタにマッチしない場合：フォーカス中のinputに試みる
  const focused = document.activeElement;
  if (focused && focused.tagName === 'INPUT' && isLikelyOTPInput(focused)) {
    fillInput(focused, code);
    showToast(`OTPを自動入力しました: ${code}`);
    return true;
  }

  showToast('OTP入力欄が見つかりませんでした。手動で貼り付けてください（Ctrl+V）', 'warn');
  return false;
}

// inputに値をセットし、React/Vue等のフレームワークにも変更を通知
function fillInput(input, code) {
  input.focus();

  // React の場合、nativeInputValueSetter を使わないと onChange が発火しない
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, 'value'
  )?.set;

  if (nativeInputValueSetter) {
    nativeInputValueSetter.call(input, code);
  } else {
    input.value = code;
  }

  // 各種イベントを発火してフレームワークに変更を伝える
  ['input', 'change', 'keyup'].forEach(eventName => {
    input.dispatchEvent(new Event(eventName, { bubbles: true, cancelable: true }));
  });
}

// 要素が画面上に表示されているか確認
function isVisible(el) {
  const style = window.getComputedStyle(el);
  return style.display !== 'none'
    && style.visibility !== 'hidden'
    && style.opacity !== '0'
    && el.offsetParent !== null;
}

// フォーカス中のinputがOTP欄らしいか推測
function isLikelyOTPInput(input) {
  const hints = [input.name, input.id, input.placeholder, input.className]
    .join(' ').toLowerCase();
  return hints.includes('otp') || hints.includes('code') || hints.includes('token')
    || hints.includes('verify') || hints.includes('認証') || hints.includes('コード')
    || (input.maxLength === 6);
}

// ========== トースト通知 ==========

function showToast(text, type = 'info') {
  // 既存トーストを削除
  document.getElementById('__gmail-otp-toast')?.remove();

  const colors = {
    info: { bg: '#1a73e8', text: '#fff' },
    warn: { bg: '#f57c00', text: '#fff' },
    error: { bg: '#d32f2f', text: '#fff' }
  };
  const c = colors[type] || colors.info;

  const toast = document.createElement('div');
  toast.id = '__gmail-otp-toast';
  toast.textContent = text;
  Object.assign(toast.style, {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    background: c.bg,
    color: c.text,
    padding: '12px 20px',
    borderRadius: '8px',
    fontSize: '14px',
    fontFamily: 'sans-serif',
    zIndex: '2147483647',
    boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
    maxWidth: '320px',
    lineHeight: '1.4',
    transition: 'opacity 0.3s',
    opacity: '1'
  });

  document.body.appendChild(toast);

  // 3秒後にフェードアウト
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ========== background からのメッセージ受信 ==========

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'AUTOFILL_OTP') {
    const success = autofillOTP(msg.code);
    sendResponse({ success });
  }
  return true;
});
