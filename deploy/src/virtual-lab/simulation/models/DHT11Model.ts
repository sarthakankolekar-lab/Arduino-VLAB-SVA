import type { PlacedComponent } from '../../types';
import type {
  DHT11RuntimeState,
  DHT11Settings,
  ResolvedPinSignal,
} from '../SimulationTypes';

export const DEFAULT_DHT11_SETTINGS: DHT11Settings = {
  temperatureC: 24,
  humidityPct: 48,
};

export function clampDht11Settings(settings?: Partial<DHT11Settings>): DHT11Settings {
  const temperatureC = Math.max(
    0,
    Math.min(50, Math.round(settings?.temperatureC ?? DEFAULT_DHT11_SETTINGS.temperatureC)),
  );
  const humidityPct = Math.max(
    20,
    Math.min(90, Math.round(settings?.humidityPct ?? DEFAULT_DHT11_SETTINGS.humidityPct)),
  );
  return { temperatureC, humidityPct };
}

export function evaluateDHT11Model(
  comp: PlacedComponent,
  displayName: string,
  settings: DHT11Settings,
  vccSig: ResolvedPinSignal | undefined,
  gndSig: ResolvedPinSignal | undefined,
  dataSig: ResolvedPinSignal | undefined,
): DHT11RuntimeState {
  const { temperatureC, humidityPct } = clampDht11Settings(settings);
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
  const dataConnected = Boolean(dataSig?.isConnected);

  return {
    type: 'temp-sensor',
    componentId: comp.id,
    name: displayName,
    isPowered,
    temperatureC,
    humidityPct,
    statusText: !isPowered
      ? 'Unpowered (needs VCC + GND)'
      : !dataConnected
        ? `${temperatureC}°C · ${humidityPct}% (DATA open)`
        : `${temperatureC}°C · ${humidityPct}% RH`,
  };
}
