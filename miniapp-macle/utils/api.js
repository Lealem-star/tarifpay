const TOKEN_KEY = 'tarifpay_macle_token';
const BASE_URL_KEY = 'tarifpay_macle_api_url';

const RENDER_API = 'https://tarifpay.onrender.com/api/v1';
const LOCAL_API = 'http://localhost:4000/api/v1';

function getApiBaseUrl() {
  try {
    const saved = ma.getStorageSync(BASE_URL_KEY);
    if (saved && typeof saved === 'string' && saved.trim()) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch (e) {}
  return RENDER_API;
}

function setApiBaseUrl(url) {
  try {
    ma.setStorageSync(BASE_URL_KEY, String(url || '').trim().replace(/\/+$/, ''));
  } catch (e) {}
}

function getToken() {
  try {
    return ma.getStorageSync(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function setToken(token) {
  try {
    if (token) {
      ma.setStorageSync(TOKEN_KEY, token);
    } else {
      ma.removeStorageSync(TOKEN_KEY);
    }
  } catch (e) {}
}

function request(path, options) {
  const opts = options || {};
  const token = getToken();
  const header = {
    'Content-Type': 'application/json',
  };
  if (token) {
    header.Authorization = 'Bearer ' + token;
  }

  ma.request({
    url: getApiBaseUrl() + path,
    method: opts.method || 'GET',
    data: opts.data || undefined,
    header,
    success(res) {
      const status = res.statusCode || 200;
      const body = res.data || {};
      if (status >= 200 && status < 300) {
        if (opts.success) opts.success(body);
      } else {
        const msg = (body && body.error) || 'Request failed (' + status + ')';
        if (opts.fail) opts.fail(new Error(msg));
      }
    },
    fail(err) {
      const msg = (err && err.errMsg) || 'Network error';
      if (opts.fail) opts.fail(new Error(msg));
    },
  });
}

function formatEtb(value) {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return '0';
  return num.toLocaleString('en', { maximumFractionDigits: 2 });
}

function spaceCode(code) {
  const clean = String(code || '').replace(/\D/g, '');
  return clean.replace(/(.{2})(?=.)/g, '$1 ');
}

const AM_LABELS = {
  'Join a Taxi': 'ታክሲ ይቀላቀሉ',
  Profile: 'መገለጫ',
  'Leave Trip': 'ጉዞ ውጣ',
  'Driver ID': 'የአሽከርካሪ መለያ',
  'Tap here to pay': 'ለመክፈል እዚህ ጠቅ ያድርጉ',
  'Pay Fare': 'ክፍያ ይፈጽሙ',
  'Plays out loud on the driver phone': 'በሽፌሩ ስልክ ላይ በድምፅ ይሰማል',
  'Passenger Profile': 'የተሳፋሪ መገለጫ',
  'TarifPay Coin': 'TarifPay ኮይን',
  Dashboard: 'ዳሽቦርድ',
  'Travel History': 'የጉዞ ታሪክ',
  Seat: 'መቀመጫ',
  AMOUNT: 'መጠን',
  PAY: 'ልክፈል',
};

function tr(lang, key) {
  if (lang === 'am' && AM_LABELS[key]) return AM_LABELS[key];
  return key;
}

module.exports = {
  RENDER_API,
  LOCAL_API,
  getApiBaseUrl,
  setApiBaseUrl,
  getToken,
  setToken,
  request,
  formatEtb,
  spaceCode,
  tr,
};
