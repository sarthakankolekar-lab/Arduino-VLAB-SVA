import type { PlacedComponent } from '../../types';
import type { LedRuntimeState, ResolvedPinSignal } from '../SimulationTypes';

export function evaluateLedModel(
  comp: PlacedComponent,
  displayName: string,
  anodeSig: ResolvedPinSignal | undefined,
  cathodeSig: ResolvedPinSignal | undefined,
): LedRuntimeState {
  const isAnodeConnected = Boolean(anodeSig?.isConnected);
  const isCathodeConnected = Boolean(cathodeSig?.isConnected);

  if (!isAnodeConnected || !isCathodeConnected) {
    return {
      type: 'led',
      componentId: comp.id,
      name: displayName,
      isOn: false,
      brightness: 0,
      reversedPolarity: false,
      missingResistor: false,
      disconnected: true,
      statusText: !isAnodeConnected && !isCathodeConnected
        ? 'Unconnected'
        : !isAnodeConnected
          ? 'Anode (+) open'
          : 'Cathode (−) open',
    };
  }

  const anodeV = anodeSig?.voltage ?? null;
  const cathodeV = cathodeSig?.voltage ?? null;

  if (anodeV === null || cathodeV === null) {
    return {
      type: 'led',
      componentId: comp.id,
      name: displayName,
      isOn: false,
      brightness: 0,
      reversedPolarity: false,
      missingResistor: false,
      disconnected: false,
      statusText: 'Idle (Floating net)',
    };
  }

  if (anodeSig?.isShorted || cathodeSig?.isShorted) {
    return {
      type: 'led',
      componentId: comp.id,
      name: displayName,
      isOn: false,
      brightness: 0,
      reversedPolarity: false,
      missingResistor: false,
      disconnected: false,
      statusText: 'Shorted net fault',
    };
  }

  const reverseV = cathodeV - anodeV;
  if (reverseV > 0.8) {
    return {
      type: 'led',
      componentId: comp.id,
      name: displayName,
      isOn: false,
      brightness: 0,
      reversedPolarity: true,
      missingResistor: false,
      disconnected: false,
      statusText: 'Reversed polarity (+/− swapped)',
    };
  }

  const forwardV = anodeV - cathodeV;
  const hasReturnToGnd = Boolean(cathodeSig?.hasGroundPath || cathodeV <= 0.6);
  const hasPower = Boolean(anodeSig?.hasPowerPath || anodeV >= 1.6);

  if (forwardV >= 1.6 && hasReturnToGnd && hasPower) {
    const totalSeriesOhms =
      (anodeSig?.seriesResistanceOhms ?? 0) + (cathodeSig?.seriesResistanceOhms ?? 0);
    const missingResistor = totalSeriesOhms === 0;

    // Behavioral luminance curve: 220Ω = bright, 1kΩ = medium, 10kΩ = dim, scaled by drive voltage
    const resistorAttenuation =
      totalSeriesOhms === 0
        ? 1.0
        : totalSeriesOhms <= 330
          ? 0.96
          : totalSeriesOhms <= 1200
            ? 0.58
            : Math.max(0.18, Math.min(0.45, 2200 / totalSeriesOhms));

    const voltageScale = Math.max(0.12, Math.min(1, (forwardV - 1.2) / 3.8));
    const pwmScale = Math.max(0, Math.min(1, anodeSig?.pwmDuty ?? 1));
    const brightness = Number((voltageScale * resistorAttenuation * pwmScale).toFixed(2));

    return {
      type: 'led',
      componentId: comp.id,
      name: displayName,
      isOn: brightness > 0.05,
      brightness,
      reversedPolarity: false,
      missingResistor,
      disconnected: false,
      statusText: missingResistor
        ? `ON (${Math.round(brightness * 100)}% · No resistor!)`
        : `ON (${Math.round(brightness * 100)}%)`,
    };
  }

  return {
    type: 'led',
    componentId: comp.id,
    name: displayName,
    isOn: false,
    brightness: 0,
    reversedPolarity: false,
    missingResistor: false,
    disconnected: false,
    statusText: 'OFF (0V)',
  };
}
