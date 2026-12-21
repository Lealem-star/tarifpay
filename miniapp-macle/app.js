const api = require('./utils/api');

App({
  globalData: {
    passenger: null,
    lang: 'en',
  },

  onLaunch() {
    this.ensurePassengerSession();
  },

  ensurePassengerSession(callback) {
    const self = this;
    const existingToken = api.getToken();
    if (existingToken) {
      api.request('/passenger/me', {
        method: 'GET',
        success(res) {
          self.globalData.passenger = res.passenger;
          if (callback) callback(res.passenger);
        },
        fail() {
          api.setToken('');
          self.performAutoSignIn(callback);
        },
      });
      return;
    }
    this.performAutoSignIn(callback);
  },

  performAutoSignIn(callback) {
    const self = this;
    const finishLogin = function (authCode) {
      api.request('/telebirr/auth', {
        method: 'POST',
        data: { authCode: authCode || 'sandbox_macle_auth_code' },
        success(res) {
          if (res.token) api.setToken(res.token);
          if (res.passenger) self.globalData.passenger = res.passenger;
          if (callback) callback(res.passenger || null);
        },
        fail() {
          if (callback) callback(null);
        },
      });
    };

    if (typeof ma !== 'undefined' && typeof ma.getAuthCode === 'function') {
      ma.getAuthCode({
        scopes: ['AUTH_USER'],
        success(res) {
          finishLogin(res.authCode || res.token || 'macle_auth_code');
        },
        fail() {
          finishLogin('sandbox_macle_auth_code');
        },
      });
    } else {
      finishLogin('sandbox_macle_auth_code');
    }
  },
});
