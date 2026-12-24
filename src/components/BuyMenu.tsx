import { Shield, X } from 'lucide-react';
import {
  ARMOR_PRICE,
  WEAPONS,
  getWeaponDisplayLabel,
  type Team,
  type WeaponId,
} from '../game/types';

interface BuyMenuProps {
  team: Team;
  cash: number;
  armor: number;
  primaryWeapon: WeaponId | null;
  canBuy: boolean;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyArmor: () => void;
  onClose: () => void;
}

const ORDER: WeaponId[] = ['pistol', 'smg', 'shotgun', 'rifle'];

export function BuyMenu({
  team,
  cash,
  armor,
  primaryWeapon,
  canBuy,
  onBuyWeapon,
  onBuyArmor,
  onClose,
}: BuyMenuProps) {
  const accent = team === 'cops' ? 'text-sky-400' : 'text-amber-400';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-2xl rounded-lg border border-white/15 bg-[#121820] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              Loadout & Gear
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              <span>{team === 'cops' ? 'Police Armory' : 'Black Market'}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className={`font-mono-tab font-semibold ${accent}`}>
                ${cash.toLocaleString()} Available
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/10 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close buy menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ORDER.map((id) => {
            const w = WEAPONS[id];
            const owned = id === 'pistol' || primaryWeapon === id;
            const affordable = cash >= w.price || owned;
            const label = getWeaponDisplayLabel(id, team);

            return (
              <button
                key={id}
                type="button"
                disabled={!canBuy || !affordable}
                onClick={() => onBuyWeapon(id)}
                className={`flex flex-col justify-between rounded-md border p-4 text-left transition-colors ${
                  owned
                    ? 'border-amber-400/60 bg-amber-500/10'
                    : canBuy && affordable
                      ? 'border-white/12 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.07]'
                      : 'cursor-not-allowed border-white/5 bg-white/[0.015] opacity-45'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-display text-base font-bold text-white">{label}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{w.description}</div>
                  </div>
                  <span className="font-mono-tab whitespace-nowrap text-sm font-semibold text-amber-400">
                    {owned ? 'Owned' : w.price === 0 ? 'Free' : `$${w.price.toLocaleString()}`}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-300 font-mono-tab">
                  <span>DMG {w.damage}{w.pellets > 1 ? `×${w.pellets}` : ''}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>MAG {w.magSize}/{w.reserveMax}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{w.auto ? 'Auto' : 'Semi'}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={!canBuy || armor >= 100 || cash < ARMOR_PRICE}
            onClick={onBuyArmor}
            className={`flex items-center justify-between gap-4 rounded-md border px-4 py-2.5 text-sm transition-colors ${
              armor >= 100
                ? 'border-sky-400/50 bg-sky-500/10 text-sky-200'
                : canBuy && cash >= ARMOR_PRICE
                  ? 'border-white/15 bg-white/[0.04] text-white hover:bg-white/[0.08]'
                  : 'cursor-not-allowed border-white/5 bg-white/[0.015] text-slate-500'
            }`}
          >
            <span className="flex items-center gap-2 font-medium whitespace-nowrap">
              <Shield className="h-4 w-4 text-sky-400" />
              Kevlar Vest + Helmet
            </span>
            <span className="font-mono-tab font-semibold text-amber-400 whitespace-nowrap">
              {armor >= 100 ? 'Equipped' : `$${ARMOR_PRICE}`}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
          >
            Resume Match (B)
          </button>
        </div>
      </div>
    </div>
  );
}
