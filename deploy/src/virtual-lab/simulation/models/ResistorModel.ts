import type { PlacedComponent, ResistorOhms } from '../../types';
import type { ResistorRuntimeState, ResolvedPinSignal } from '../SimulationTypes';

const RESISTOR_OHMS_MAP: Record<ResistorOhms, number> = {
  '220': 220,
  '1k': 1000,
  '10k': 10000,
};

export function getResistorOhms(variant?: ResistorOhms): number {
  return RESISTOR_OHMS_MAP[variant ?? '220'] ?? 220;
}

export function evaluateResistorModel(
  comp: PlacedComponent,
  displayName: string,
  leadASig: ResolvedPinSignal | undefined,
  leadBSig: ResolvedPinSignal | undefined,
): ResistorRuntimeState {
  const variant: ResistorOhms = comp.variant ?? '220';
  const ohms = getResistorOhms(variant);
  const connectedTerminals =
    (leadASig?.isConnected ? 1 : 0) + (leadBSig?.isConnected ? 1 : 0);

  const vA = leadASig?.voltage ?? null;
  const vB = leadBSig?.voltage ?? null;
  const voltageDropV =
    vA !== null && vB !== null ? Number(Math.abs(vA - vB).toFixed(2)) : 0;

  let statusText = `${variant}Ω`;
  if (connectedTerminals === 0) {
    statusText = `${variant}Ω · Unconnected`;
  } else if (connectedTerminals === 1) {
    statusText = `${variant}Ω · 1 lead open`;
  } else if (vA !== null && vB !== null) {
    statusText = `${variant}Ω · Conducting`;
  } else {
    statusText = `${variant}Ω · Idle`;
  }

  return {
    type: 'resistor',
    componentId: comp.id,
    name: displayName,
    variant,
    ohms,
    connectedTerminals,
    voltageDropV,
    statusText,
  };
}
