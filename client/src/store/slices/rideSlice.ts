import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { DriverLookupResponse } from '../../types';

export interface RideState {
  lookup: DriverLookupResponse | null;
  selectedSeats: number[];
  paySheetOpen: boolean;
}

const initialState: RideState = {
  lookup: null,
  selectedSeats: [],
  paySheetOpen: false,
};

const rideSlice = createSlice({
  name: 'ride',
  initialState,
  reducers: {
    setRideLookup(state, action: PayloadAction<DriverLookupResponse | null>) {
      state.lookup = action.payload;
      if (!action.payload) {
        state.selectedSeats = [];
        state.paySheetOpen = false;
      }
    },
    toggleRideSeat(state, action: PayloadAction<number>) {
      const seatNumber = action.payload;
      if (state.selectedSeats.includes(seatNumber)) {
        state.selectedSeats = state.selectedSeats.filter((s) => s !== seatNumber);
      } else {
        state.selectedSeats = [...state.selectedSeats, seatNumber].sort(
          (a, b) => a - b,
        );
      }
    },
    clearRideSeats(state) {
      state.selectedSeats = [];
    },
    setPaySheetOpen(state, action: PayloadAction<boolean>) {
      state.paySheetOpen = action.payload;
    },
    resetRide(state) {
      state.lookup = null;
      state.selectedSeats = [];
      state.paySheetOpen = false;
    },
  },
});

export const {
  setRideLookup,
  toggleRideSeat,
  clearRideSeats,
  setPaySheetOpen,
  resetRide,
} = rideSlice.actions;

export default rideSlice.reducer;
