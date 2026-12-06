export interface BoardHotspot {
  id: string;
  label: string;
  code: string;
  description: string;
  /** Normalized bounding box over the Arduino UNO R3 studio image (0-100%) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Optical focus point used for touch/keyboard inspection (0-100%) */
  focusX: number;
  focusY: number;
  /** Preferred offset direction for the floating magnifier lens in px */
  lensOffset: { x: number; y: number };
  /** Preferred side of the lens for the floating info panel */
  cardSide: 'left' | 'right' | 'bottom';
}

export const BOARD_IMAGE_SRC = '/assets/arduino-uno-r3-studio.png';
export const BOARD_ASPECT_RATIO = 1200 / 896; // Native aspect ratio of studio board asset
export const MAGNIFIER_ZOOM = 2.75;

export const BOARD_HOTSPOTS: BoardHotspot[] = [
  {
    id: 'digital-pins',
    label: 'DIGITAL PINS',
    code: 'D0 – D13 · PWM~',
    description:
      '14 digital input/output pins (0–13) used to read digital signals and control connected devices.',
    x: 36.2,
    y: 11.4,
    width: 51.8,
    height: 16.5,
    focusX: 62.0,
    focusY: 18.8,
    lensOffset: { x: 115, y: 150 },
    cardSide: 'left',
  },
  {
    id: 'reset-button',
    label: 'RESET Button',
    code: 'ATMEGA328P RESET',
    description:
      'The RESET button restarts the Arduino Uno by resetting the ATmega328P microcontroller. It restarts the running program from the beginning without deleting the uploaded sketch.',
    x: 19.0,
    y: 12.8,
    width: 6.8,
    height: 8.6,
    focusX: 22.4,
    focusY: 17.1,
    lensOffset: { x: 155, y: 120 },
    cardSide: 'right',
  },
  {
    id: 'usb-port',
    label: 'USB PORT',
    code: 'USB TYPE-B · 5V',
    description:
      'Used to upload programs from a computer and supply power to the board.',
    x: 9.2,
    y: 23.8,
    width: 17.5,
    height: 19.5,
    focusX: 18.0,
    focusY: 33.5,
    lensOffset: { x: 160, y: 65 },
    cardSide: 'right',
  },
  {
    id: 'dc-jack',
    label: 'DC POWER JACK',
    code: '7–12V DC INPUT',
    description:
      'Allows the Arduino board to receive power from an external DC power adapter.',
    x: 14.0,
    y: 70.5,
    width: 17.0,
    height: 16.5,
    focusX: 22.5,
    focusY: 78.5,
    lensOffset: { x: 160, y: -125 },
    cardSide: 'right',
  },
  {
    id: 'microcontroller',
    label: 'MICROCONTROLLER',
    code: 'ATMEGA328P · 16MHZ',
    description:
      'ATmega328P — the brain of Arduino UNO that executes uploaded programs and controls operations.',
    x: 47.8,
    y: 56.5,
    width: 39.2,
    height: 17.2,
    focusX: 67.5,
    focusY: 65.0,
    lensOffset: { x: -135, y: -150 },
    cardSide: 'left',
  },
  {
    id: 'power-pins',
    label: 'POWER PINS',
    code: '3.3V · 5V · GND',
    description:
      'Provides 5V, 3.3V and GND connections for powering and grounding external components.',
    x: 45.8,
    y: 74.5,
    width: 23.2,
    height: 14.5,
    focusX: 57.5,
    focusY: 81.8,
    lensOffset: { x: -135, y: -160 },
    cardSide: 'left',
  },
  {
    id: 'analog-pins',
    label: 'ANALOG PINS',
    code: 'A0 – A5 · 10-BIT ADC',
    description:
      'Six analog input pins (A0–A5) used to read varying voltage signals.',
    x: 70.5,
    y: 74.5,
    width: 17.8,
    height: 14.5,
    focusX: 79.4,
    focusY: 81.8,
    lensOffset: { x: -160, y: -150 },
    cardSide: 'left',
  },
];
