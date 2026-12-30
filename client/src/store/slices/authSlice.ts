import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import {
  getAdminToken,
  setAdminToken,
  setPassengerToken,
} from '../../lib/api';
import type { AdminUser, PassengerProfile } from '../../types';

export interface AuthState {
  admin: AdminUser | null;
  adminChecking: boolean;
  passenger: PassengerProfile | null;
}

const initialState: AuthState = {
  admin: null,
  adminChecking: Boolean(getAdminToken()),
  passenger: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAdmin(state, action: PayloadAction<AdminUser | null>) {
      state.admin = action.payload;
      state.adminChecking = false;
    },
    setAdminChecking(state, action: PayloadAction<boolean>) {
      state.adminChecking = action.payload;
    },
    logoutAdmin(state) {
      setAdminToken(null);
      state.admin = null;
      state.adminChecking = false;
    },
    setPassenger(state, action: PayloadAction<PassengerProfile | null>) {
      state.passenger = action.payload;
    },
    logoutPassenger(state) {
      setPassengerToken(null);
      state.passenger = null;
    },
  },
});

export const {
  setAdmin,
  setAdminChecking,
  logoutAdmin,
  setPassenger,
  logoutPassenger,
} = authSlice.actions;

export default authSlice.reducer;
