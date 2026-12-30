import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { safeStorageGet, safeStorageSet } from '../../lib/api';
import type { Lang, PortalTheme } from '../../types';

const LANG_KEY = 'tarifpay_lang';
const PORTAL_THEME_KEY = 'tarifpay_portal_theme';

function getInitialLang(): Lang {
  const saved = safeStorageGet(LANG_KEY);
  return saved === 'en' ? 'en' : 'am';
}

function getInitialPortalTheme(): PortalTheme {
  const saved = safeStorageGet(PORTAL_THEME_KEY);
  return saved === 'dark' || saved === 'system' ? saved : 'light';
}

export interface UiState {
  lang: Lang;
  portalTheme: PortalTheme;
  landingTargetSection: string | null;
}

const initialState: UiState = {
  lang: getInitialLang(),
  portalTheme: getInitialPortalTheme(),
  landingTargetSection: null,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setLang(state, action: PayloadAction<Lang>) {
      state.lang = action.payload;
      safeStorageSet(LANG_KEY, action.payload);
    },
    toggleLang(state) {
      const next: Lang = state.lang === 'en' ? 'am' : 'en';
      state.lang = next;
      safeStorageSet(LANG_KEY, next);
    },
    setPortalTheme(state, action: PayloadAction<PortalTheme>) {
      state.portalTheme = action.payload;
      safeStorageSet(PORTAL_THEME_KEY, action.payload);
    },
    setLandingTargetSection(state, action: PayloadAction<string | null>) {
      state.landingTargetSection = action.payload;
    },
  },
});

export const {
  setLang,
  toggleLang,
  setPortalTheme,
  setLandingTargetSection,
} = uiSlice.actions;

export default uiSlice.reducer;
