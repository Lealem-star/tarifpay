import {
  Clock,
  Edit3,
  ImagePlus,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { adminApiRequest, formatAddisDate } from '../../lib/api';
import {
  addisDateTimeLocalToIso,
  getAddisDateTimeLocal,
  isoToAddisDateTimeLocal,
} from '../../lib/ethiopianCalendar';
import type {
  AdminCampaignBannerItem,
  BannerButtonAction,
  BannerDisplayMode,
  Lang,
} from '../../types';

interface CampaignBannersManagerProps {
  lang?: Lang;
  canManage: boolean;
  onNotify: (msg: string, ok?: boolean) => void;
}

const ACTION_OPTIONS: Array<{
  value: BannerButtonAction;
  label: string;
  defaultEn: string;
  defaultAm: string;
}> = [
  {
    value: 'SCROLL_REWARDS',
    label: 'Scroll to Rewards (#rewards)',
    defaultEn: 'See rules',
    defaultAm: 'ደንቦችን ይመልከቱ',
  },
  {
    value: 'JOIN_RIDE',
    label: 'Open Passenger Ride App',
    defaultEn: 'Join a Ride',
    defaultAm: 'ጉዞ ይቀላቀሉ',
  },
  {
    value: 'SCROLL_DRIVERS',
    label: 'Scroll to Drivers & Passengers',
    defaultEn: 'Learn More',
    defaultAm: 'ተጨማሪ እወቅ',
  },
  {
    value: 'NONE',
    label: 'No CTA Button',
    defaultEn: '',
    defaultAm: '',
  },
];

async function compressBannerImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read banner image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file selected.'));
      img.onload = () => {
        const maxWidth = 1440;
        const maxHeight = 640;
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const high = canvas.toDataURL('image/jpeg', 0.85);
        if (high.length > 900_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(high);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function runtimeStatusBadge(status: AdminCampaignBannerItem['runtimeStatus']): string {
  switch (status) {
    case 'LIVE':
      return 'bg-emerald-100 text-emerald-800';
    case 'SCHEDULED':
      return 'bg-sky-100 text-sky-800';
    case 'EXPIRED':
      return 'bg-slate-200 text-slate-700';
    case 'PAUSED':
    default:
      return 'bg-amber-100 text-amber-800';
  }
}

export function CampaignBannersManager({
  lang = 'en',
  canManage,
  onNotify,
}: CampaignBannersManagerProps) {
  const [banners, setBanners] = useState<AdminCampaignBannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCampaignBannerItem | null>(null);

  const [titleEn, setTitleEn] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [buttonAction, setButtonAction] = useState<BannerButtonAction>('SCROLL_REWARDS');
  const [buttonLabelEn, setButtonLabelEn] = useState('See rules');
  const [buttonLabelAm, setButtonLabelAm] = useState('ደንቦችን ይመልከቱ');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [displayMode, setDisplayMode] = useState<BannerDisplayMode>('ALWAYS');
  const [startAt, setStartAt] = useState(getAddisDateTimeLocal(0));
  const [endAt, setEndAt] = useState(getAddisDateTimeLocal(7));
  const [durationSeconds, setDurationSeconds] = useState('5');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApiRequest<{ banners: AdminCampaignBannerItem[] }>(
        '/admin/campaigns/banners',
      );
      setBanners(res.banners);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to load landing banners.',
        false,
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadBanners();
  }, [loadBanners]);

  function openCreate() {
    setEditing(null);
    setTitleEn('');
    setTitleAm('');
    setButtonAction('SCROLL_REWARDS');
    setButtonLabelEn('See rules');
    setButtonLabelAm('ደንቦችን ይመልከቱ');
    setImageDataUrl('');
    setDisplayMode('ALWAYS');
    setStartAt(getAddisDateTimeLocal(0));
    setEndAt(getAddisDateTimeLocal(7));
    setDurationSeconds('5');
    setSortOrder(String(banners.length));
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(b: AdminCampaignBannerItem) {
    setEditing(b);
    setTitleEn(b.titleEn);
    setTitleAm(b.titleAm);
    setButtonAction(b.buttonAction);
    setButtonLabelEn(b.buttonLabelEn ?? '');
    setButtonLabelAm(b.buttonLabelAm ?? '');
    setImageDataUrl(b.imageDataUrl);
    setDisplayMode(b.displayMode);
    setStartAt(b.startAt ? isoToAddisDateTimeLocal(b.startAt) : getAddisDateTimeLocal(0));
    setEndAt(b.endAt ? isoToAddisDateTimeLocal(b.endAt) : getAddisDateTimeLocal(7));
    setDurationSeconds(String(b.durationSeconds ?? 5));
    setSortOrder(String(b.sortOrder ?? 0));
    setIsActive(b.isActive);
    setModalOpen(true);
  }

  async function handleImagePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressBannerImage(file);
      setImageDataUrl(compressed);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to load banner image.',
        false,
      );
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!imageDataUrl) {
      onNotify('Please upload a banner image first.', false);
      return;
    }

    setBusy(true);
    try {
      const payload = {
        titleEn: titleEn.trim(),
        titleAm: titleAm.trim(),
        buttonAction,
        buttonLabelEn:
          buttonAction === 'NONE' ? null : buttonLabelEn.trim() || null,
        buttonLabelAm:
          buttonAction === 'NONE' ? null : buttonLabelAm.trim() || null,
        imageDataUrl,
        displayMode,
        startAt: displayMode === 'SCHEDULED' ? addisDateTimeLocalToIso(startAt) : null,
        endAt:
          displayMode === 'SCHEDULED' && endAt
            ? addisDateTimeLocalToIso(endAt)
            : null,
        durationSeconds: Math.min(60, Math.max(2, Number(durationSeconds) || 5)),
        sortOrder: Math.max(0, Number(sortOrder) || 0),
        isActive,
      };

      if (editing) {
        await adminApiRequest(`/admin/campaigns/banners/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Banner updated successfully.');
      } else {
        await adminApiRequest('/admin/campaigns/banners', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Banner uploaded and saved.');
      }
      setModalOpen(false);
      await loadBanners();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save banner.',
        false,
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(b: AdminCampaignBannerItem) {
    setBusy(true);
    try {
      await adminApiRequest(`/admin/campaigns/banners/${b.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !b.isActive }),
      });
      onNotify(b.isActive ? 'Banner paused.' : 'Banner activated.');
      await loadBanners();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to toggle banner.',
        false,
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(b: AdminCampaignBannerItem) {
    setBusy(true);
    try {
      await adminApiRequest(`/admin/campaigns/banners/${b.id}`, {
        method: 'DELETE',
      });
      onNotify('Banner deleted.');
      await loadBanners();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete banner.',
        false,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Landing Page Campaign Banners
          </h2>
          <p className="text-xs text-slate-500">
            Upload banner graphics, set English/Amharic headlines, CTA actions, slide duration, and Always-On or Scheduled timing modes.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FDB82B] px-4 py-2 text-xs font-extrabold text-slate-900 shadow-xs hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Upload Banner
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading landing banners...
        </div>
      ) : banners.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No banners configured yet. Click <strong>Upload Banner</strong> to publish your first landing slider banner.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {banners.map((b) => (
            <div
              key={b.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col"
            >
              <div className="relative h-44 w-full bg-[#0B2239]">
                <img
                  src={b.imageDataUrl}
                  alt={b.titleEn}
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B2239]/90 via-[#0B2239]/40 to-transparent" />
                <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${runtimeStatusBadge(
                      b.runtimeStatus,
                    )}`}
                  >
                    {b.runtimeStatus}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    <Clock className="h-3 w-3 text-[#FDB82B]" />
                    {b.displayMode === 'ALWAYS' ? 'Always On' : 'Scheduled'} · {b.durationSeconds}s
                  </span>
                </div>
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <div className="text-sm font-extrabold line-clamp-1">
                    {b.titleEn}
                  </div>
                  <div className="text-xs font-semibold text-slate-200 line-clamp-1">
                    {b.titleAm}
                  </div>
                </div>
              </div>

              <div className="flex-1 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1 text-xs text-slate-600">
                  <div>
                    <span className="font-bold text-slate-800">CTA:</span>{' '}
                    {b.buttonAction === 'NONE'
                      ? 'None'
                      : `${b.buttonLabelEn || 'Button'} (${b.buttonAction})`}
                  </div>
                  {b.displayMode === 'SCHEDULED' && (
                    <div>
                      <span className="font-bold text-slate-800">Schedule:</span>{' '}
                      {b.startAt ? formatAddisDate(b.startAt) : 'Now'} →{' '}
                      {b.endAt ? formatAddisDate(b.endAt) : 'No end'}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400">
                    Order #{b.sortOrder} · Updated by {b.updatedBy ?? b.createdBy}
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEdit(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleActive(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {b.isActive ? (
                        <>
                          <Pause className="h-3.5 w-3.5 text-amber-600" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-emerald-600" />
                          Activate
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(b)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSave}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Landing Banner' : 'Upload New Landing Banner'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Image Upload & Live Preview */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Banner Image * (Widescreen landscape recommended)
              </label>
              <div className="flex flex-col gap-3">
                {imageDataUrl ? (
                  <div className="relative h-44 w-full overflow-hidden rounded-xl bg-[#0B2239] border border-slate-200">
                    <img
                      src={imageDataUrl}
                      alt="Banner preview"
                      className="h-full w-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239]/90 via-[#0B2239]/60 to-transparent" />
                    <div className="absolute inset-y-0 left-4 flex items-center max-w-sm">
                      <span className="text-sm font-extrabold text-white">
                        {(lang === 'am' ? titleAm : titleEn) || 'Headline preview'}
                      </span>
                    </div>
                  </div>
                ) : null}

                <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100">
                  <ImagePlus className="h-4 w-4 text-amber-600" />
                  <span>{imageDataUrl ? 'Replace Banner Image' : 'Choose Image File'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleImagePicked(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Texts */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Headline (English) *
                </label>
                <input
                  required
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="Pay, Win a Car! Campaign coming soon..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Headline (Amharic) *
                </label>
                <input
                  required
                  value={titleAm}
                  onChange={(e) => setTitleAm(e.target.value)}
                  placeholder="ይክፈሉ፣ መኪና ያሸንፉ! ..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* CTA Action & Labels */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Button Action
                </label>
                <select
                  value={buttonAction}
                  onChange={(e) => {
                    const next = e.target.value as BannerButtonAction;
                    setButtonAction(next);
                    const preset = ACTION_OPTIONS.find((a) => a.value === next);
                    if (preset && preset.value !== 'NONE') {
                      setButtonLabelEn(preset.defaultEn);
                      setButtonLabelAm(preset.defaultAm);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-amber-400"
                >
                  {ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {buttonAction !== 'NONE' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Button Text (English)
                    </label>
                    <input
                      value={buttonLabelEn}
                      onChange={(e) => setButtonLabelEn(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Button Text (Amharic)
                    </label>
                    <input
                      value={buttonLabelAm}
                      onChange={(e) => setButtonLabelAm(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Time Mode + Duration + Order */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Timing Mode (Time of Mode)
                  </label>
                  <select
                    value={displayMode}
                    onChange={(e) =>
                      setDisplayMode(e.target.value as BannerDisplayMode)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-amber-400"
                  >
                    <option value="ALWAYS">Always On (While Active)</option>
                    <option value="SCHEDULED">Scheduled Time Window</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Slide Display Time (Seconds)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {displayMode === 'SCHEDULED' && (
                <div className="grid gap-3 sm:grid-cols-2 pt-1">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Start Date &amp; Time (Ethiopian · Addis Ababa)
                    </label>
                    <div className="flex items-center gap-2">
                      <EthiopianDatePicker
                        value={startAt.slice(0, 10)}
                        onChange={(ymd) =>
                          setStartAt(`${ymd}T${startAt.slice(11, 16) || '00:00'}`)
                        }
                        lang={lang}
                        align="left"
                        className="flex-1"
                      />
                      <input
                        type="time"
                        value={startAt.slice(11, 16) || '00:00'}
                        onChange={(e) =>
                          setStartAt(`${startAt.slice(0, 10)}T${e.target.value || '00:00'}`)
                        }
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      End Date &amp; Time (Ethiopian · Addis Ababa)
                    </label>
                    <div className="flex items-center gap-2">
                      <EthiopianDatePicker
                        value={endAt.slice(0, 10)}
                        onChange={(ymd) =>
                          setEndAt(`${ymd}T${endAt.slice(11, 16) || '23:59'}`)
                        }
                        lang={lang}
                        align="right"
                        className="flex-1"
                      />
                      <input
                        type="time"
                        value={endAt.slice(11, 16) || '23:59'}
                        onChange={(e) =>
                          setEndAt(`${endAt.slice(0, 10)}T${e.target.value || '23:59'}`)
                        }
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#FDB82B]"
                />
                <span>Active immediately (visible on public landing page during schedule)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#FDB82B] px-5 py-2 text-xs font-extrabold text-slate-900 hover:bg-amber-400 disabled:opacity-50"
              >
                {busy ? 'Saving...' : editing ? 'Save Changes' : 'Publish Banner'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
