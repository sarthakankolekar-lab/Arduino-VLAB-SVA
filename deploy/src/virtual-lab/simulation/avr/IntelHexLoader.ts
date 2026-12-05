export const ATMEGA328P_FLASH_BYTES = 32 * 1024; // 32 KB (16,384 16-bit words)

export type IntelHexErrorCode =
  | 'EMPTY_INPUT'
  | 'MALFORMED_RECORD'
  | 'INVALID_CHECKSUM'
  | 'UNSUPPORTED_RECORD_TYPE'
  | 'ADDRESS_OUT_OF_RANGE'
  | 'MISSING_EOF'
  | 'NO_PROGRAM_DATA';

export class IntelHexError extends Error {
  readonly code: IntelHexErrorCode;
  readonly lineNumber?: number;

  constructor(code: IntelHexErrorCode, message: string, lineNumber?: number) {
    super(message);
    this.name = 'IntelHexError';
    this.code = code;
    this.lineNumber = lineNumber;
  }
}

export interface FirmwareSegment {
  address: number;
  length: number;
}

export interface LoadedFirmware {
  /** Exact 32 KB (or maxFlashBytes) byte buffer ready for ATmega328P flash */
  flash: Uint8Array;
  /** 16-bit word view of `flash` matching `avr8js` `CPU(progMem)` */
  programWords: Uint16Array;
  /** Total program data bytes written across data records */
  byteLength: number;
  /** Highest written flash address + 1 (0 if empty) */
  highestAddress: number;
  /** Number of valid Intel HEX records processed */
  recordCount: number;
  /** Contiguous flash address spans written */
  segments: FirmwareSegment[];
}

export interface ParseIntelHexOptions {
  maxFlashBytes?: number;
}

const HEX_LINE_RE = /^:[0-9a-fA-F]+$/;

function parseHexByte(line: string, offset: number): number {
  return Number.parseInt(line.slice(offset, offset + 2), 16);
}

/**
 * Parses and validates an Intel HEX firmware string into an ATmega328P-sized flash buffer.
 * Supports:
 *  - 0x00 Data records
 *  - 0x01 End-of-File record
 *  - 0x02 Extended Segment Address records
 *  - 0x04 Extended Linear Address records
 */
export function parseIntelHex(
  hexText: string,
  options: ParseIntelHexOptions = {},
): LoadedFirmware {
  const maxFlashBytes = options.maxFlashBytes ?? ATMEGA328P_FLASH_BYTES;
  if (!Number.isInteger(maxFlashBytes) || maxFlashBytes <= 0 || maxFlashBytes % 2 !== 0) {
    throw new IntelHexError(
      'ADDRESS_OUT_OF_RANGE',
      `Invalid maxFlashBytes configuration (${maxFlashBytes}); expected positive even byte size.`,
    );
  }

  const trimmedInput = hexText.trim();
  if (!trimmedInput) {
    throw new IntelHexError('EMPTY_INPUT', 'Intel HEX input is empty.');
  }

  const flash = new Uint8Array(maxFlashBytes);
  const rawLines = hexText.split(/\r?\n/);

  let baseAddress = 0;
  let sawEof = false;
  let dataByteCount = 0;
  let highestAddress = 0;
  let recordCount = 0;
  const segments: FirmwareSegment[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const lineNumber = i + 1;
    const line = rawLines[i].trim();
    if (!line) continue;

    if (sawEof) {
      throw new IntelHexError(
        'MALFORMED_RECORD',
        `Unexpected data after Intel HEX EOF record at line ${lineNumber}.`,
        lineNumber,
      );
    }

    if (!HEX_LINE_RE.test(line)) {
      throw new IntelHexError(
        'MALFORMED_RECORD',
        `Malformed Intel HEX record syntax at line ${lineNumber}.`,
        lineNumber,
      );
    }

    // Minimum record length is `:LLAAAATTCC` = 11 chars, and hex payload must be even-length
    if (line.length < 11 || (line.length - 1) % 2 !== 0) {
      throw new IntelHexError(
        'MALFORMED_RECORD',
        `Invalid Intel HEX record length at line ${lineNumber}.`,
        lineNumber,
      );
    }

    const byteCount = parseHexByte(line, 1);
    const expectedLineLength = 1 + (4 + byteCount + 1) * 2;
    if (line.length !== expectedLineLength) {
      throw new IntelHexError(
        'MALFORMED_RECORD',
        `Record byte count (${byteCount}) does not match line length at line ${lineNumber}.`,
        lineNumber,
      );
    }

    // Verify 2's complement 8-bit checksum across all record bytes
    let checksumSum = 0;
    const totalRecordBytes = 4 + byteCount + 1;
    for (let b = 0; b < totalRecordBytes; b++) {
      checksumSum = (checksumSum + parseHexByte(line, 1 + b * 2)) & 0xff;
    }
    if (checksumSum !== 0) {
      throw new IntelHexError(
        'INVALID_CHECKSUM',
        `Intel HEX checksum mismatch at line ${lineNumber}.`,
        lineNumber,
      );
    }

    const offsetAddr = (parseHexByte(line, 3) << 8) | parseHexByte(line, 5);
    const recordType = parseHexByte(line, 7);
    recordCount += 1;

    switch (recordType) {
      case 0x00: {
        const absStart = baseAddress + offsetAddr;
        const absEnd = absStart + byteCount;
        if (absStart < 0 || absEnd > maxFlashBytes) {
          throw new IntelHexError(
            'ADDRESS_OUT_OF_RANGE',
            `Firmware address range [0x${absStart.toString(16).toUpperCase()}, 0x${absEnd.toString(16).toUpperCase()}) at line ${lineNumber} exceeds ATmega328P flash capacity (${maxFlashBytes} bytes).`,
            lineNumber,
          );
        }

        for (let b = 0; b < byteCount; b++) {
          flash[absStart + b] = parseHexByte(line, 9 + b * 2);
        }

        if (byteCount > 0) {
          const prev = segments[segments.length - 1];
          if (prev && prev.address + prev.length === absStart) {
            prev.length += byteCount;
          } else {
            segments.push({ address: absStart, length: byteCount });
          }
          dataByteCount += byteCount;
          if (absEnd > highestAddress) {
            highestAddress = absEnd;
          }
        }
        break;
      }

      case 0x01: {
        if (byteCount !== 0 || offsetAddr !== 0) {
          throw new IntelHexError(
            'MALFORMED_RECORD',
            `Invalid EOF record payload at line ${lineNumber}.`,
            lineNumber,
          );
        }
        sawEof = true;
        break;
      }

      case 0x02: {
        if (byteCount !== 2 || offsetAddr !== 0) {
          throw new IntelHexError(
            'MALFORMED_RECORD',
            `Invalid Extended Segment Address record at line ${lineNumber}.`,
            lineNumber,
          );
        }
        const segment = (parseHexByte(line, 9) << 8) | parseHexByte(line, 11);
        baseAddress = segment * 16;
        break;
      }

      case 0x04: {
        if (byteCount !== 2 || offsetAddr !== 0) {
          throw new IntelHexError(
            'MALFORMED_RECORD',
            `Invalid Extended Linear Address record at line ${lineNumber}.`,
            lineNumber,
          );
        }
        const upper16 = (parseHexByte(line, 9) << 8) | parseHexByte(line, 11);
        baseAddress = upper16 * 65536;
        break;
      }

      default: {
        throw new IntelHexError(
          'UNSUPPORTED_RECORD_TYPE',
          `Unsupported Intel HEX record type 0x${recordType.toString(16).padStart(2, '0').toUpperCase()} at line ${lineNumber}.`,
          lineNumber,
        );
      }
    }
  }

  if (!sawEof) {
    throw new IntelHexError(
      'MISSING_EOF',
      'Intel HEX firmware is missing required EOF record (:00000001FF).',
    );
  }

  if (dataByteCount === 0) {
    throw new IntelHexError(
      'NO_PROGRAM_DATA',
      'Intel HEX contains an EOF record but zero program data bytes.',
    );
  }

  const programWords = new Uint16Array(flash.buffer, flash.byteOffset, maxFlashBytes / 2);

  return {
    flash,
    programWords,
    byteLength: dataByteCount,
    highestAddress,
    recordCount,
    segments,
  };
}
