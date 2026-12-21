const api = require('../../utils/api');

Page({
  data: {
    passenger: {},
    travels: [],
  },

  onShow() {
    const self = this;
    api.request('/passenger/me', {
      method: 'GET',
      success(res) {
        self.setData({
          passenger: res.passenger || {},
          travels: res.travels || [],
        });
      },
    });
  },
});
