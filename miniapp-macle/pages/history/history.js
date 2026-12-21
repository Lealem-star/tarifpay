const api = require('../../utils/api');

Page({
  data: {
    passenger: {},
    travels: [],
    totalSpentFmt: '0',
    avgCostFmt: '0.0',
  },

  onShow() {
    const self = this;
    api.request('/passenger/me', {
      method: 'GET',
      success(res) {
        const p = res.passenger || {};
        const avg = p.totalTrips > 0 ? p.totalSpent / p.totalTrips : 0;
        const travels = (res.travels || []).map(function (t) {
          return Object.assign({}, t, {
            amountFmt: api.formatEtb(t.amount),
            routeLabel: t.route
              ? t.route.fromName + ' → ' + t.route.toName
              : t.driver.carModel,
          });
        });
        self.setData({
          passenger: p,
          totalSpentFmt: api.formatEtb(p.totalSpent || 0),
          avgCostFmt: avg.toFixed(1),
          travels,
        });
      },
    });
  },
});
