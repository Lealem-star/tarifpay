import { Check } from 'lucide-react';

interface VehicleSeatSelectorProps {
  carModel: string;
  seats: boolean[];
  selectedSeats: number[];
  onToggleSeat: (seatNumber: number) => void;
  disabled?: boolean;
}

export function VehicleSeatSelector({
  carModel,
  seats,
  selectedSeats,
  onToggleSeat,
  disabled = false,
}: VehicleSeatSelectorProps) {
  const normalized = carModel.trim().toLowerCase();
  const isBajaj = normalized.includes('bajaj') || normalized.includes('tripod');

  if (isBajaj) {
    const bajajSeats = Math.max(1, seats.length);
    return (
      <div className="relative mx-auto w-72 pt-5">
        <div className="mx-auto h-6 w-10 rounded-t-xl bg-slate-900" />
        <div className="relative -mt-1 rounded-t-[110px] rounded-b-[32px] border-[3px] border-slate-900 bg-blue-700 p-4 shadow-md">
          <div className="rounded-t-[75px] rounded-b-[20px] border-[3px] border-slate-900 bg-neutral-400 p-3.5">
            <div className="mb-4 flex flex-col items-center">
              <div className="mb-2 h-2 w-16 rounded-full bg-slate-900" />
              <div className="h-12 w-14 rounded-xl border-[3px] border-slate-900 bg-[#3D6AA5]" />
            </div>
            <div
              className={`grid gap-2 ${
                bajajSeats === 1
                  ? 'grid-cols-1'
                  : bajajSeats === 2
                    ? 'grid-cols-2'
                    : bajajSeats === 3
                      ? 'grid-cols-3'
                      : 'grid-cols-2'
              }`}
            >
              {Array.from({ length: bajajSeats }, (_, idx) => idx + 1).map((num) => (
                <SeatButton
                  key={num}
                  num={num}
                  paid={Boolean(seats[num - 1])}
                  selected={selectedSeats.includes(num)}
                  disabled={disabled}
                  onSelect={() => onToggleSeat(num)}
                  compact
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (seats.length <= 5) {
    const total = Math.max(1, seats.length);
    const rearSeats = Array.from({ length: Math.max(0, total - 1) }, (_, idx) => idx + 2);
    return (
      <div className="relative mx-auto w-76">
        <div className="absolute top-[28%] -left-3 h-7 w-6 rounded-l-lg border-[3px] border-slate-900 bg-slate-600" />
        <div className="absolute top-[28%] -right-3 h-7 w-6 rounded-r-lg border-[3px] border-slate-900 bg-slate-600" />
        <div className="rounded-t-[84px] rounded-b-[42px] border-[3px] border-slate-900 bg-[#EBE5D6] px-5 pt-14 pb-5 shadow-md">
          <div className="rounded-t-xl rounded-b-[30px] border-[3px] border-slate-900 bg-[#A9A9A9] p-3.5">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <div className="flex items-center justify-center">
                <div className="h-16 w-14 rounded-xl border-[3px] border-slate-900 bg-[#3D6AA5]" />
              </div>
              <SeatButton
                num={1}
                paid={Boolean(seats[0])}
                selected={selectedSeats.includes(1)}
                disabled={disabled}
                onSelect={() => onToggleSeat(1)}
              />
              {rearSeats.map((num) => (
                <SeatButton
                  key={num}
                  num={num}
                  paid={Boolean(seats[num - 1])}
                  selected={selectedSeats.includes(num)}
                  disabled={disabled}
                  onSelect={() => onToggleSeat(num)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isBus = seats.length > 12;
  return (
    <div className="mx-auto w-80 rounded-t-[64px] rounded-b-[30px] border-[3px] border-slate-900 bg-[#EBE5D6] px-4 pt-9 pb-4 shadow-md">
      <div className="rounded-2xl border-[3px] border-slate-900 bg-[#A9A9A9] p-3">
        <div className="mb-3 flex items-center justify-between">
          <div className="h-11 w-12 rounded-xl border-[3px] border-slate-900 bg-[#3D6AA5]" />
          {!isBus && seats.length >= 1 && (
            <SeatButton
              num={1}
              paid={Boolean(seats[0])}
              selected={selectedSeats.includes(1)}
              disabled={disabled}
              onSelect={() => onToggleSeat(1)}
              compact
            />
          )}
        </div>
        <div className={`grid gap-2 ${isBus ? 'grid-cols-4' : 'grid-cols-3'}`}>
          {(isBus ? seats : seats.slice(1)).map((_, idx) => {
            const num = isBus ? idx + 1 : idx + 2;
            return (
              <SeatButton
                key={num}
                num={num}
                paid={Boolean(seats[num - 1])}
                selected={selectedSeats.includes(num)}
                disabled={disabled}
                onSelect={() => onToggleSeat(num)}
                compact
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SeatButton({
  num,
  paid,
  selected,
  disabled,
  onSelect,
  compact = false,
}: {
  num: number;
  paid: boolean;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  compact?: boolean;
}) {
  const seatColor = paid
    ? '#22B455'
    : selected
      ? '#3D6AA5'
      : '#C2957B';

  return (
    <button
      type="button"
      disabled={disabled || paid}
      onClick={onSelect}
      className={`relative mx-auto flex flex-col items-center justify-center rounded-xl transition ${
        compact ? 'h-14 w-13 p-1' : 'h-20 w-18 p-2'
      } ${
        selected
          ? 'border-2 border-blue-600 bg-blue-500/15'
          : 'border border-white/30 bg-white/15'
      } ${paid ? 'opacity-65' : 'hover:scale-105'}`}
    >
      {selected && (
        <span className="absolute -top-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white shadow">
          <Check className="h-3 w-3 stroke-[3]" />
        </span>
      )}
      <svg viewBox="0 0 40 46" className={compact ? 'h-9 w-9' : 'h-13 w-13'}>
        <rect x="12" y="2" width="16" height="7" rx="3" fill={seatColor} />
        <path
          d="M8 14c0-4 3-6 6-6h12c3 0 6 2 6 6v14l4 6v6H4v-6l4-6z"
          fill={seatColor}
        />
      </svg>
      <span
        className={`absolute flex items-center justify-center rounded-full bg-[#FDB82B] font-bold text-slate-900 ${
          compact ? 'h-5 w-5 text-[11px]' : 'h-6 w-6 text-xs'
        }`}
      >
        {num}
      </span>
    </button>
  );
}
