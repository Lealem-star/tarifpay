const api = require('../../utils/api');

Page({
  data: {
    passenger: {},
    travels: [],
    totalSpentFmt: '0',
    avgCostFmt: '0.0',
    editing: false,
    nameInput: '',
  },

  onShow() {
    this.loadProfile();
  },

  loadProfile() {
    const self = this;
    api.request('/passenger/me', {
      method: 'GET',
      success(res) {
        const p = res.passenger || {};
        const travels = (res.travels || []).slice(0, 3).map(function (t) {
          return Object.assign({}, t, {
            amountFmt: api.formatEtb(t.amount),
            routeLabel: t.route
              ? t.route.fromName + ' → ' + t.route.toName
              : t.driver.carModel,
          });
        });
        const avg = p.totalTrips > 0 ? p.totalSpent / p.totalTrips : 0;
        self.setData({
          passenger: p,
          nameInput: p.fullName || '',
          totalSpentFmt: api.formatEtb(p.totalSpent || 0),
          avgCostFmt: avg.toFixed(1),
          travels,
        });
      },
    });
  },

  toggleEdit() {
    this.setData({ editing: !this.data.editing });
  },

  onNameInput(e) {
    this.setData({ nameInput: e.detail.value });
  },

  saveName() {
    const self = this;
    const name = String(self.data.nameInput || '').trim();
    if (name.length < 2) return;
    api.request('/passenger/me', {
      method: 'PATCH',
      data: { fullName: name },
      success(res) {
        getApp().globalData.passenger = res.passenger;
        self.setData({ passenger: res.passenger, editing: false });
        ma.showToast({ title: 'Saved', icon: 'success' });
      },
    });
  },

  goCoins() {
    ma.navigateTo({ url: '/pages/coins/coins' });
  },

  goHistory() {
    ma.navigateTo({ url: '/pages/history/history' });
  },
});
