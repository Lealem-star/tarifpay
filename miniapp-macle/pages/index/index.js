const api = require('../../utils/api');

function buildLabels(lang) {
  return {
    joinTaxi: api.tr(lang, 'Join a Taxi'),
    profile: api.tr(lang, 'Profile'),
    leaveTrip: api.tr(lang, 'Leave Trip'),
    driverId: api.tr(lang, 'Driver ID'),
    nextStopSub: api.tr(lang, 'Plays out loud on the driver phone'),
    tapToPay: api.tr(lang, 'Tap here to pay'),
    payFare: api.tr(lang, 'Pay Fare'),
    seat: api.tr(lang, 'Seat'),
    amount: api.tr(lang, 'AMOUNT'),
    payAction: api.tr(lang, 'PAY'),
  };
}

function resolveVehicleType(carModel, seatCount) {
  const m = String(carModel || '').toLowerCase();
  if (m.indexOf('bajaj') !== -1 || m.indexOf('tripod') !== -1 || seatCount === 3) {
    return 'bajaj';
  }
  if (seatCount <= 5) return 'taxi';
  if (seatCount > 12) return 'bus';
  return 'minibus';
}

Page({
  data: {
    lang: 'en',
    labels: buildLabels('en'),
    coinsBalance: 0,
    driverCodeInput: '380058',
    apiDisplay: api.getApiBaseUrl().replace(/^https?:\/\//, ''),
    joined: false,
    loading: false,
    driver: null,
    activeRoute: null,
    activeTrip: null,
    vehicleType: 'taxi',
    seatItems: [],
    selectedSeat: null,
    stops: [],
    selectedStopId: '',
    isBasicMode: false,
    customAmount: '50',
    fareFormatted: '50',
    displayAmount: '50',
    spacedCode: '',
    showPaySheet: false,
    sandboxOrder: null,
    sandboxPin: '',
    paying: false,
    toastText: '',
    toastOk: false,
  },

  onLoad(options) {
    const app = getApp();
    const lang = app.globalData.lang || 'en';
    this.setData({
      lang,
      labels: buildLabels(lang),
      apiDisplay: api.getApiBaseUrl().replace(/^https?:\/\//, ''),
    });
    this.syncPassengerCoins();

    if (options && options.driver) {
      this.setData({ driverCodeInput: options.driver });
      this.fetchDriver(options.driver);
    }
  },

  onShow() {
    const app = getApp();
    const lang = app.globalData.lang || 'en';
    this.setData({
      lang,
      labels: buildLabels(lang),
      apiDisplay: api.getApiBaseUrl().replace(/^https?:\/\//, ''),
    });
    this.syncPassengerCoins();
  },

  syncPassengerCoins() {
    const self = this;
    const app = getApp();
    if (app.globalData.passenger) {
      self.setData({ coinsBalance: app.globalData.passenger.coinsBalance || 0 });
    }
    app.ensurePassengerSession(function (passenger) {
      if (passenger) {
        self.setData({ coinsBalance: passenger.coinsBalance || 0 });
      }
    });
  },

  showToastMsg(text, ok) {
    const self = this;
    self.setData({ toastText: text, toastOk: Boolean(ok) });
    setTimeout(function () {
      self.setData({ toastText: '' });
    }, 3200);
  },

  toggleLang() {
    const next = this.data.lang === 'en' ? 'am' : 'en';
    getApp().globalData.lang = next;
    this.setData({
      lang: next,
      labels: buildLabels(next),
    });
  },

  openMenu() {
    const self = this;
    ma.showActionSheet({
      itemList: [
        api.tr(self.data.lang, 'Passenger Profile'),
        api.tr(self.data.lang, 'TarifPay Coin'),
        api.tr(self.data.lang, 'Travel History'),
        'Switch API Server',
      ],
      success(res) {
        if (res.tapIndex === 0) ma.navigateTo({ url: '/pages/profile/profile' });
        if (res.tapIndex === 1) ma.navigateTo({ url: '/pages/coins/coins' });
        if (res.tapIndex === 2) ma.navigateTo({ url: '/pages/history/history' });
        if (res.tapIndex === 3) self.switchServer();
      },
    });
  },

  goCoins() {
    ma.navigateTo({ url: '/pages/coins/coins' });
  },

  switchServer() {
    const current = api.getApiBaseUrl();
    const next = current === api.RENDER_API ? api.LOCAL_API : api.RENDER_API;
    api.setApiBaseUrl(next);
    api.setToken('');
    this.setData({ apiDisplay: next.replace(/^https?:\/\//, '') });
    this.syncPassengerCoins();
    this.showToastMsg('Switched to ' + next.replace(/^https?:\/\//, ''), true);
  },

  onDriverCodeInput(e) {
    this.setData({ driverCodeInput: e.detail.value });
  },

  handleJoinTap() {
    const code = String(this.data.driverCodeInput || '').trim();
    if (!code) {
      this.showToastMsg('Enter a driver ID.', false);
      return;
    }
    this.fetchDriver(code);
  },

  handleScanQr() {
    const self = this;
    if (typeof ma.scanCode !== 'function') {
      self.showToastMsg('QR scanner not available.', false);
      return;
    }
    ma.scanCode({
      success(res) {
        const raw = res.result || '';
        const cleaned = String(raw).replace(/^LK-/i, '').trim();
        if (cleaned) {
          self.setData({ driverCodeInput: cleaned });
          self.fetchDriver(cleaned);
        }
      },
      fail() {
        self.showToastMsg('Scan cancelled.', false);
      },
    });
  },

  fetchDriver(code) {
    const self = this;
    const clean = String(code).replace(/^LK-/i, '').replace(/\s+/g, '');
    self.setData({ loading: true });

    api.request('/passenger/driver/' + encodeURIComponent(clean), {
      method: 'GET',
      success(res) {
        const drv = res.driver;
        const trip = res.activeTrip;
        const route = res.activeRoute;
        const seatCount = (trip && trip.seatCount) || drv.seatCount || 5;
        const seats = (trip && trip.seats) || [];
        const seatItems = [];
        for (let i = 0; i < seatCount; i++) {
          seatItems.push({ num: i + 1, paid: Boolean(seats[i]) });
        }
        const fare = route ? Number(route.fare) : 50;
        self.setData({
          loading: false,
          joined: true,
          driver: drv,
          activeRoute: route,
          activeTrip: trip,
          vehicleType: resolveVehicleType(drv.carModel, seatCount),
          seatItems,
          selectedSeat: null,
          stops: (route && route.stops) || [],
          selectedStopId: '',
          isBasicMode: drv.paymentMode === 'BASIC',
          customAmount: String(fare),
          fareFormatted: api.formatEtb(fare),
          displayAmount: api.formatEtb(fare),
          spacedCode: api.spaceCode(drv.driverCode),
        });
      },
      fail(err) {
        self.setData({ loading: false });
        self.showToastMsg(err.message || 'Driver not found.', false);
      },
    });
  },

  handleBackOrLeave() {
    if (this.data.joined) {
      this.handleLeaveTrip();
    }
  },

  handleLeaveTrip() {
    this.setData({
      joined: false,
      driver: null,
      activeTrip: null,
      selectedSeat: null,
      showPaySheet: false,
      sandboxOrder: null,
    });
  },

  onSelectSeat(e) {
    const paid = e.currentTarget.dataset.paid;
    const seat = Number(e.currentTarget.dataset.seat);
    if (paid) {
      this.showToastMsg('Seat ' + seat + ' is already paid.', false);
      return;
    }
    this.setData({ selectedSeat: seat });
  },

  handleNextStop() {
    const self = this;
    if (!self.data.driver) return;
    api.request('/passenger/next-stop', {
      method: 'POST',
      data: {
        driverCode: self.data.driver.driverCode,
        seatNumber: self.data.selectedSeat || undefined,
      },
      success() {
        self.showToastMsg('ጫፍ ወራጅ አለ sent to driver!', true);
      },
      fail(err) {
        self.showToastMsg(err.message || 'Could not notify driver.', false);
      },
    });
  },

  openPaySheet() {
    if (!this.data.activeTrip) {
      this.showToastMsg('Driver has not started a trip yet.', false);
      return;
    }
    if (!this.data.isBasicMode && !this.data.selectedSeat) {
      this.showToastMsg('Please select your seat first.', false);
      return;
    }
    this.setData({
      showPaySheet: true,
      sandboxOrder: null,
      sandboxPin: '',
    });
  },

  closePaySheet() {
    this.setData({
      showPaySheet: false,
      sandboxOrder: null,
      sandboxPin: '',
    });
  },

  onSelectStop(e) {
    const id = e.currentTarget.dataset.id || '';
    const fare = this.data.activeRoute ? Number(this.data.activeRoute.fare) : 50;
    const stop = this.data.stops.find(function (s) {
      return s.id === id;
    });
    const amt = stop ? Number(stop.fare) : fare;
    this.setData({
      selectedStopId: id,
      displayAmount: api.formatEtb(amt),
    });
  },

  onAmountInput(e) {
    this.setData({ customAmount: e.detail.value });
  },

  onPinInput(e) {
    this.setData({ sandboxPin: e.detail.value });
  },

  handleStartPay() {
    const self = this;
    const stopId = self.data.selectedStopId;
    const routeFare = self.data.activeRoute ? Number(self.data.activeRoute.fare) : 50;
    const stop = self.data.stops.find(function (s) {
      return s.id === stopId;
    });
    const amount = stop
      ? Number(stop.fare)
      : self.data.isBasicMode
        ? Number(self.data.customAmount || 0)
        : routeFare;

    if (!(amount > 0)) {
      self.showToastMsg('Enter an amount above 0.', false);
      return;
    }

    self.setData({ paying: true });
    api.request('/telebirr/pre-order', {
      method: 'POST',
      data: {
        driverCode: self.data.driver.driverCode,
        seatNumber: self.data.selectedSeat || undefined,
        stopId: stopId || undefined,
        amount: self.data.isBasicMode && !stopId ? amount : undefined,
      },
      success(preOrder) {
        self.setData({ paying: false });
        if (preOrder.mode === 'live' && typeof ma.startPay === 'function') {
          ma.startPay({
            rawRequest: preOrder.rawRequest,
            success() {
              self.afterPaymentSuccess(10);
            },
            fail() {
              self.showToastMsg('Payment cancelled.', false);
            },
          });
        } else if (preOrder.mode === 'live' && typeof ma.tradePay === 'function') {
          ma.tradePay({
            tradeNO: preOrder.prepayId,
            orderStr: preOrder.rawRequest,
            success() {
              self.afterPaymentSuccess(10);
            },
            fail() {
              self.showToastMsg('Payment cancelled.', false);
            },
          });
        } else {
          self.setData({ sandboxOrder: preOrder });
        }
      },
      fail(err) {
        self.setData({ paying: false });
        self.showToastMsg(err.message || 'Payment failed. Please try again.', false);
      },
    });
  },

  handleSandboxConfirm() {
    const self = this;
    if (!self.data.sandboxOrder) return;
    if (!/^\d{4,6}$/.test(self.data.sandboxPin || '')) {
      self.showToastMsg('Enter a 4-6 digit Telebirr sandbox PIN.', false);
      return;
    }

    self.setData({ paying: true });
    api.request('/telebirr/sandbox-confirm', {
      method: 'POST',
      data: { merchOrderId: self.data.sandboxOrder.merchOrderId },
      success(res) {
        self.setData({ paying: false });
        self.afterPaymentSuccess(res.coinsEarned || 10);
      },
      fail(err) {
        self.setData({ paying: false });
        self.showToastMsg(err.message || 'Payment failed.', false);
      },
    });
  },

  afterPaymentSuccess(coinsEarned) {
    const drvCode = this.data.driver.driverCode;
    this.setData({
      showPaySheet: false,
      sandboxOrder: null,
      sandboxPin: '',
    });
    this.showToastMsg('Payment successful! +' + coinsEarned + ' TarifPay coin', true);
    this.fetchDriver(drvCode);
    this.syncPassengerCoins();
  },
});
