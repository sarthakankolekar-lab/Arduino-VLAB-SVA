import type { PlacedComponent } from '../../types';
import type { BuzzerRuntimeState, ResolvedPinSignal } from '../SimulationTypes';

export function evaluateBuzzerModel(
  comp: PlacedComponent,
  displayName: string,
  posSig: ResolvedPinSignal | undefined,
  negSig: ResolvedPinSignal | undefined,
): BuzzerRuntimeState {
  if (!posSig?.isConnected || !negSig?.isConnected) {
    return {
      type: 'buzzer',
      componentId: comp.id,
      name: displayName,
      isActive: false,
      frequencyHz: 0,
      reversedPolarity: false,
      disconnected: true,
      statusText: !posSig?.isConnected && !negSig?.isConnected
        ? 'Unconnected'
        : 'Terminal open',
    };
  }

  const posV = posSig.voltage;
  const negV = negSig.voltage;
  const toneHz = posSig.toneFrequencyHz ?? 0;
  const hasGroundReturn = Boolean(negSig.hasGroundPath || (negV !== null && negV <= 0.6));

  if (posSig.isShorted || negSig.isShorted || (!toneHz && (posV === null || negV === null))) {
    return {
      type: 'buzzer',
      componentId: comp.id,
      name: displayName,
      isActive: false,
      frequencyHz: 0,
      reversedPolarity: false,
      disconnected: false,
      statusText: posSig.isShorted || negSig.isShorted ? 'Shorted net' : 'Silent (Idle)',
    };
  }

  if (toneHz > 0 && hasGroundReturn) {
    return {
      type: 'buzzer',
      componentId: comp.id,
      name: displayName,
      isActive: true,
      frequencyHz: Math.round(toneHz),
      reversedPolarity: false,
      disconnected: false,
      statusText: `Tone (${Math.round(toneHz)} Hz)`,
    };
  }

  if (negV !== null && posV !== null && negV - posV > 0.8) {
    return {
      type: 'buzzer',
      componentId: comp.id,
      name: displayName,
      isActive: false,
      frequencyHz: 0,
      reversedPolarity: true,
      disconnected: false,
      statusText: 'Reversed polarity (+/−)',
    };
  }

  const driveV = (posV ?? 0) - (negV ?? 0);
  const isActive =
    posV !== null && negV !== null && driveV >= 2.2 && hasGroundReturn && Boolean(posSig.hasPowerPath);

  const frequencyHz = isActive ? Math.round(2000 + (Math.min(5, driveV) / 5) * 450) : 0;

  return {
    type: 'buzzer',
    componentId: comp.id,
    name: displayName,
    isActive,
    frequencyHz,
    reversedPolarity: false,
    disconnected: false,
    statusText: isActive ? `Buzzing (${frequencyHz} Hz)` : 'Silent',
  };
}
