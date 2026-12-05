import type { PlacedComponent } from '../../types';
import type {
  ResolvedPinSignal,
  UltrasonicRuntimeState,
  UltrasonicSettings,
} from '../SimulationTypes';

export const DEFAULT_ULTRASONIC_SETTINGS: UltrasonicSettings = {
  distanceCm: 48,
  minCm: 2,
  maxCm: 400,
};

export function clampUltrasonicSettings(
  settings?: Partial<UltrasonicSettings>,
): UltrasonicSettings {
  const minCm = Math.max(2, Math.min(100, Math.round(settings?.minCm ?? DEFAULT_ULTRASONIC_SETTINGS.minCm)));
  const maxCm = Math.max(minCm + 10, Math.min(500, Math.round(settings?.maxCm ?? DEFAULT_ULTRASONIC_SETTINGS.maxCm)));
  const rawDist = settings?.distanceCm ?? DEFAULT_ULTRASONIC_SETTINGS.distanceCm;
  const distanceCm = Math.max(minCm, Math.min(maxCm, Math.round(rawDist)));
  return { distanceCm, minCm, maxCm };
}

export function evaluateUltrasonicModel(
  comp: PlacedComponent,
  displayName: string,
  settings: UltrasonicSettings,
  vccSig: ResolvedPinSignal | undefined,
  gndSig: ResolvedPinSignal | undefined,
  trigSig: ResolvedPinSignal | undefined,
  echoSig: ResolvedPinSignal | undefined,
): UltrasonicRuntimeState {
  const { distanceCm, minCm, maxCm } = clampUltrasonicSettings(settings);
  const vccOk =
    Boolean(vccSig?.isConnected) &&
    !vccSig?.isShorted &&
    vccSig?.voltage != null &&
    vccSig.voltage >= 3.8;
  const gndOk =
    Boolean(gndSig?.isConnected) &&
    !gndSig?.isShorted &&
    Boolean(gndSig?.hasGroundPath || (gndSig?.voltage != null && gndSig.voltage <= 0.5));

  const isPowered = vccOk && gndOk;
  const trigActive = isPowered && Boolean(trigSig?.isConnected) && (trigSig?.voltage ?? 0) >= 2.2;
  const echoConnected = Boolean(echoSig?.isConnected);
  const echoPulseUs = Math.round(distanceCm * 58);

  let statusText = `${distanceCm} cm`;
  if (!isPowered) {
    statusText = 'Unpowered (needs 5V + GND)';
  } else if (!echoConnected && !trigSig?.isConnected) {
    statusText = `${distanceCm} cm · Signal pins open`;
  } else {
    statusText = `${distanceCm} cm · ${echoPulseUs} µs echo`;
  }

  return {
    type: 'ultrasonic',
    componentId: comp.id,
    name: displayName,
    isPowered,
    distanceCm,
    minCm,
    maxCm,
    echoPulseUs,
    echoActive: isPowered && echoConnected,
    trigActive,
    statusText,
  };
}
