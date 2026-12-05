export type AvrPortId = 'B' | 'C' | 'D';

export type UnoPwmChannel = 'OC0A' | 'OC0B' | 'OC1A' | 'OC1B' | 'OC2A' | 'OC2B';

export interface UnoPinMapping {
  /** Virtual Lab / Arduino UNO pin ID (`D0`–`D13`, `A0`–`A5`) */
  pinId: string;
  /** Arduino digital pin index (`0`–`13` for digital, `14`–`19` for `A0`–`A5`) */
  digitalNumber: number;
  /** Display label */
  label: string;
  /** ATmega328P GPIO port (`B` | `C` | `D`) */
  port: AvrPortId;
  /** Bit position (0..7) within PORTx / DDRx / PINx */
  bit: number;
  /** AVR datasheet pin symbol (e.g. `PB5`, `PD0`, `PC0`) */
  avrPinName: string;
  /** Hardware PWM compare output channel if supported */
  pwmChannel?: UnoPwmChannel;
  /** Hardware UART role (`D0` = RX, `D1` = TX) */
  uartRole?: 'RX' | 'TX';
  /** Analog ADC multiplexer channel (`0`–`5` for `A0`–`A5`) */
  adcChannel?: number;
  /** True for `D13` (`PB5`), wired to the UNO onboard `L` LED */
  isBuiltInLed?: boolean;
}

export const UNO_PIN_MAP: UnoPinMapping[] = [
  // PORTD: Digital pins D0..D7
  { pinId: 'D0', digitalNumber: 0, label: 'D0 (RX)', port: 'D', bit: 0, avrPinName: 'PD0', uartRole: 'RX' },
  { pinId: 'D1', digitalNumber: 1, label: 'D1 (TX)', port: 'D', bit: 1, avrPinName: 'PD1', uartRole: 'TX' },
  { pinId: 'D2', digitalNumber: 2, label: 'D2', port: 'D', bit: 2, avrPinName: 'PD2' },
  { pinId: 'D3', digitalNumber: 3, label: 'D3 ~', port: 'D', bit: 3, avrPinName: 'PD3', pwmChannel: 'OC2B' },
  { pinId: 'D4', digitalNumber: 4, label: 'D4', port: 'D', bit: 4, avrPinName: 'PD4' },
  { pinId: 'D5', digitalNumber: 5, label: 'D5 ~', port: 'D', bit: 5, avrPinName: 'PD5', pwmChannel: 'OC0B' },
  { pinId: 'D6', digitalNumber: 6, label: 'D6 ~', port: 'D', bit: 6, avrPinName: 'PD6', pwmChannel: 'OC0A' },
  { pinId: 'D7', digitalNumber: 7, label: 'D7', port: 'D', bit: 7, avrPinName: 'PD7' },

  // PORTB: Digital pins D8..D13 (PB6/PB7 are 16 MHz XTAL oscillator pins on UNO)
  { pinId: 'D8', digitalNumber: 8, label: 'D8', port: 'B', bit: 0, avrPinName: 'PB0' },
  { pinId: 'D9', digitalNumber: 9, label: 'D9 ~', port: 'B', bit: 1, avrPinName: 'PB1', pwmChannel: 'OC1A' },
  { pinId: 'D10', digitalNumber: 10, label: 'D10 ~', port: 'B', bit: 2, avrPinName: 'PB2', pwmChannel: 'OC1B' },
  { pinId: 'D11', digitalNumber: 11, label: 'D11 ~', port: 'B', bit: 3, avrPinName: 'PB3', pwmChannel: 'OC2A' },
  { pinId: 'D12', digitalNumber: 12, label: 'D12', port: 'B', bit: 4, avrPinName: 'PB4' },
  { pinId: 'D13', digitalNumber: 13, label: 'D13 (LED)', port: 'B', bit: 5, avrPinName: 'PB5', isBuiltInLed: true },

  // PORTC: Analog inputs A0..A5 (also digital D14..D19) & ADC channels 0..5
  { pinId: 'A0', digitalNumber: 14, label: 'A0', port: 'C', bit: 0, avrPinName: 'PC0', adcChannel: 0 },
  { pinId: 'A1', digitalNumber: 15, label: 'A1', port: 'C', bit: 1, avrPinName: 'PC1', adcChannel: 1 },
  { pinId: 'A2', digitalNumber: 16, label: 'A2', port: 'C', bit: 2, avrPinName: 'PC2', adcChannel: 2 },
  { pinId: 'A3', digitalNumber: 17, label: 'A3', port: 'C', bit: 3, avrPinName: 'PC3', adcChannel: 3 },
  { pinId: 'A4', digitalNumber: 18, label: 'A4', port: 'C', bit: 4, avrPinName: 'PC4', adcChannel: 4 },
  { pinId: 'A5', digitalNumber: 19, label: 'A5', port: 'C', bit: 5, avrPinName: 'PC5', adcChannel: 5 },
];

const BY_PIN_ID = new Map<string, UnoPinMapping>(UNO_PIN_MAP.map((p) => [p.pinId, p]));
const BY_DIGITAL_NUM = new Map<number, UnoPinMapping>(
  UNO_PIN_MAP.map((p) => [p.digitalNumber, p]),
);
const BY_PORT_BIT = new Map<string, UnoPinMapping>(
  UNO_PIN_MAP.map((p) => [`${p.port}:${p.bit}`, p]),
);
const BY_ADC_CHANNEL = new Map<number, UnoPinMapping>(
  UNO_PIN_MAP.filter((p) => p.adcChannel !== undefined).map((p) => [p.adcChannel!, p]),
);

export function getUnoPinById(pinId: string): UnoPinMapping | undefined {
  return BY_PIN_ID.get(pinId.toUpperCase());
}

export function getUnoPinByDigitalNumber(digitalNumber: number): UnoPinMapping | undefined {
  return BY_DIGITAL_NUM.get(digitalNumber);
}

export function getUnoPinByPortBit(port: AvrPortId, bit: number): UnoPinMapping | undefined {
  return BY_PORT_BIT.get(`${port}:${bit}`);
}

export function getUnoPinByAdcChannel(channel: number): UnoPinMapping | undefined {
  return BY_ADC_CHANNEL.get(channel);
}

export function getUnoPinsForPort(port: AvrPortId): UnoPinMapping[] {
  return UNO_PIN_MAP.filter((p) => p.port === port);
}

export function getUnoPwmPins(): UnoPinMapping[] {
  return UNO_PIN_MAP.filter((p) => p.pwmChannel !== undefined);
}
