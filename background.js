// background.js - Gmail APIでOTPを取得・管理するService Worker

const GMAIL_SEARCH_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
const OTP_PATTERN = /\b(\d{6})\b/g;
const OTP_TTL_MS = 5 * 60 * 1000; // 5分で自動削除

let storedOTP = null;
let otpExpireTimer = null;

// ========== OAuth トークン取得 ==========

async function getAuthToken(interactive = false) {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive, scopes: ['https://www.googleapis.com/auth/gmail.readonly'] }, (token) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(token);
      }
    });
  });
}

async function revokeToken(token) {
  await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${token}`);
  chrome.identity.removeCachedAuthToken({ token });
}

// ========== Gmail API ==========

async function gmailFetch(path, token) {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me${path}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Gmail API error ${res.status}: ${err?.error?.message || res.statusText}`);
  }
  return res.json();
}

// 直近5分以内の未読メールからOTPを検索
async function fetchLatestOTPFromGmail() {
  const token = await getAuthToken(true);

  // 直近5分以内のメールを検索
  const data = await gmailFetch(
    `${GMAIL_SEARCH_URL.replace('https://gmail.googleapis.com/gmail/v1/users/me', '')}?q=newer_than:5m&maxResults=10`,
    token
  );

  if (!data.messages?.length) {
    return { code: null, subject: null };
  }

  // 新しい順に最大5件チェック
  for (const msg of data.messages.slice(0, 5)) {
    const detail = await gmailFetch(`/messages/${msg.id}?format=full`, token);

    // 件名取得
    const subjectHeader = detail.payload.headers?.find(h => h.name === 'Subject');
    const subject = subjectHeader?.value || '（件名なし）';

    // 本文を再帰的に取得
    const bodyText = extractBody(detail.payload);
    const match = bodyText.match(OTP_PATTERN);

    if (match) {
      // 最初にヒットした6桁コードを返す
      return { code: match[0], subject };
    }
  }

  return { code: null, subject: null };
}

// MIMEパートを再帰的に走査してテキスト本文を抽出
function extractBody(payload) {
  if (payload.body?.data) {
    return base64Decode(payload.body.data);
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' || part.mimeType === 'text/html') {
        if (part.body?.data) return base64Decode(part.body.data);
      }
      // ネストしたparts（multipart/alternative等）を再帰探索
      const nested = extractBody(part);
      if (nested) return nested;
    }
  }
  return '';
}

function base64Decode(data) {
  try {
    return atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return '';
  }
}

// ========== OTP 保存・配布 ==========

function storeOTP(code) {
  storedOTP = code;
  clearTimeout(otpExpireTimer);
  otpExpireTimer = setTimeout(() => {
    storedOTP = null;
    chrome.storage.session.remove('latestOTP');
  }, OTP_TTL_MS);

  // セッションストレージに保存（popup.jsから参照できるよう）
  chrome.storage.session.set({
    latestOTP: { code, timestamp: Date.now() }
  });
}

// アクティブタブに自動入力メッセージを送信
async function autofillActiveTab(code) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return false;

  try {
    const result = await chrome.tabs.sendMessage(tab.id, {
      type: 'AUTOFILL_OTP',
      code
    });
    return result?.success ?? false;
  } catch {
    return false;
  }
}

// ========== メッセージハンドラ ==========

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'FETCH_OTP') {
    fetchLatestOTPFromGmail()
      .then(async ({ code, subject }) => {
        if (code) {
          storeOTP(code);
          // クリップボードにコピー（Service WorkerではClipboard APIは使えないためpopup経由）
          sendResponse({ success: true, code, subject });
        } else {
          sendResponse({ success: false, error: '直近5分のメールにOTPが見つかりませんでした' });
        }
      })
      .catch(err => {
        sendResponse({ success: false, error: err.message });
      });
    return true; // 非同期レスポンス
  }

  if (msg.type === 'AUTOFILL_NOW') {
    const code = msg.code || storedOTP;
    if (!code) {
      sendResponse({ success: false, error: 'OTPが取得されていません' });
      return true;
    }
    autofillActiveTab(code).then(success => {
      sendResponse({ success });
    });
    return true;
  }

  if (msg.type === 'LOGOUT') {
    getAuthToken(false)
      .then(token => revokeToken(token))
      .then(() => {
        storedOTP = null;
        chrome.storage.session.clear();
        sendResponse({ success: true });
      })
      .catch(() => sendResponse({ success: false }));
    return true;
  }
});
