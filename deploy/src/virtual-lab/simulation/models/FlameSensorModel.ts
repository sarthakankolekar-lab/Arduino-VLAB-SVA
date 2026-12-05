import type { PlacedComponent } from '../../types';
import type {
  FlameRuntimeState,
  FlameSensorSettings,
  ResolvedPinSignal,
} from '../SimulationTypes';

export const DEFAULT_FLAME_SETTINGS: FlameSensorSettings = {
  flameDetected: false,
  analogLevel: 940,
};

export function evaluateFlameSensorModel(
  comp: PlacedComponent,
  displayName: string,
  settings: FlameSensorSettings,
  vccSig: ResolvedPinSignal | undefined,
  gndSig: ResolvedPinSignal | undefined,
): FlameRuntimeState {
  const vccOk =
    Boolean(vccSig?.isConnected) &&
    !vccSig?.isShorted &&
    vccSig?.voltage != null &&
    vccSig.voltage >= 3.0;
  const gndOk =
    Boolean(gndSig?.isConnected) &&
    !gndSig?.isShorted &&
    Boolean(gndSig?.hasGroundPath || (gndSig?.voltage != null && gndSig.voltage <= 0.5));

  const isPowered = vccOk && gndOk;
  const flameDetected = isPowered && settings.flameDetected;

  // KY-026 active-LOW comparator digital output when IR flame detected
  const digitalOutput: 0 | 1 = isPowered ? (flameDetected ? 0 : 1) : 0;
  const analogOutput = isPowered
    ? flameDetected
      ? Math.min(settings.analogLevel, 280)
      : Math.max(settings.analogLevel, 840)
    : 0;

  return {
    type: 'flame-sensor',
    componentId: comp.id,
    name: displayName,
    isPowered,
    flameDetected,
    digitalOutput,
    analogOutput,
    statusText: !isPowered
      ? 'Unpowered (needs VCC + GND)'
      : flameDetected
        ? `Flame Detected (DO=LOW, AO=${analogOutput})`
        : `Clear (DO=HIGH, AO=${analogOutput})`,
  };
}
