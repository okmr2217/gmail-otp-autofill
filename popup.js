// popup.js

const otpCodeEl = document.getElementById('otpCode');
const otpSubjectEl = document.getElementById('otpSubject');
const btnFetch = document.getElementById('btnFetch');
const btnCopy = document.getElementById('btnCopy');
const btnAutofill = document.getElementById('btnAutofill');
const btnLogout = document.getElementById('btnLogout');
const statusEl = document.getElementById('status');

let currentCode = null;

// ========== 状態表示ヘルパー ==========

function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (type ? ` ${type}` : '');
}

function setLoading(btn, loading, label) {
  if (loading) {
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> ${label}`;
  } else {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

function showOTP(code, subject) {
  currentCode = code;
  otpCodeEl.textContent = code;
  otpCodeEl.classList.remove('empty');
  otpSubjectEl.textContent = subject ? `件名: ${subject}` : '';
  btnCopy.disabled = false;
  btnAutofill.disabled = false;
}

function clearOTP() {
  currentCode = null;
  otpCodeEl.textContent = '未取得';
  otpCodeEl.classList.add('empty');
  otpSubjectEl.textContent = '';
  btnCopy.disabled = true;
  btnAutofill.disabled = true;
}

// ========== 起動時：保存済みOTPを復元 ==========

chrome.storage.session.get('latestOTP', ({ latestOTP }) => {
  if (latestOTP?.code) {
    const age = Date.now() - latestOTP.timestamp;
    if (age < 5 * 60 * 1000) {
      showOTP(latestOTP.code, null);
      const remaining = Math.round((5 * 60 * 1000 - age) / 1000);
      setStatus(`保存済みOTP（残り約${remaining}秒）`);
    }
  }
});

// ========== Gmail から取得 ==========

btnFetch.addEventListener('click', async () => {
  setLoading(btnFetch, true, '取得中...');
  setStatus('');
  clearOTP();

  try {
    const res = await chrome.runtime.sendMessage({ type: 'FETCH_OTP' });
    if (res.success) {
      showOTP(res.code, res.subject);
      setStatus('OTPを取得しました', 'success');
    } else {
      setStatus(res.error || '取得に失敗しました', 'error');
    }
  } catch (e) {
    setStatus('エラー: ' + e.message, 'error');
  } finally {
    setLoading(btnFetch, false, 'Gmailから取得');
  }
});

// ========== クリップボードにコピー ==========

btnCopy.addEventListener('click', async () => {
  if (!currentCode) return;
  try {
    await navigator.clipboard.writeText(currentCode);
    setStatus('コピーしました！', 'success');
    const orig = btnCopy.innerHTML;
    btnCopy.innerHTML = '✓ コピー完了';
    setTimeout(() => { btnCopy.innerHTML = 'クリップボードにコピー'; }, 1500);
  } catch (e) {
    setStatus('コピーに失敗しました', 'error');
  }
});

// ========== アクティブタブに自動入力 ==========

btnAutofill.addEventListener('click', async () => {
  if (!currentCode) return;
  setLoading(btnAutofill, true, '入力中...');

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'AUTOFILL_NOW',
      code: currentCode
    });
    if (res.success) {
      setStatus('自動入力しました！', 'success');
    } else {
      setStatus('入力欄が見つかりませんでした。手動で貼り付けてください', 'error');
    }
  } catch (e) {
    setStatus('エラー: ' + e.message, 'error');
  } finally {
    setLoading(btnAutofill, false, 'アクティブなタブに自動入力');
  }
});

// ========== ログアウト ==========

btnLogout.addEventListener('click', async () => {
  if (!confirm('Googleアカウントの認証情報をクリアしますか？')) return;
  const res = await chrome.runtime.sendMessage({ type: 'LOGOUT' });
  if (res.success) {
    clearOTP();
    setStatus('ログアウトしました');
  }
});
