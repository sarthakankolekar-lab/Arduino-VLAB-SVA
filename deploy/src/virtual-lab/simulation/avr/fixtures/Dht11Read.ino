// Genuine Arduino UNO DHT11 Single-Wire Reader (DATA=D2)
// Outputs Serial diagnostics and LED indicators:
//   D12 HIGH = valid checksum read
//   D13 HIGH = temp >= 28C alert
//   D11 HIGH = timeout / disconnected / interval wait
const uint8_t DHT_PIN = 2;
const uint8_t LED_OK = 12;
const uint8_t LED_HOT = 13;
const uint8_t LED_ERR = 11;

uint32_t expectPulse(uint8_t pin, uint8_t level, uint32_t maxCount) {
  uint32_t count = 0;
  uint8_t mask = digitalPinToBitMask(pin);
  volatile uint8_t *reg = portInputRegister(digitalPinToPort(pin));
  uint8_t target = level ? mask : 0;
  while ((*reg & mask) == target) {
    if (count++ >= maxCount) {
      return 0xFFFFFFFFUL;
    }
  }
  return count;
}

int readDht11(uint8_t pin, uint8_t data[5]) {
  for (uint8_t i = 0; i < 5; i++) data[i] = 0;

  // >= 18 ms start signal LOW, then release
  pinMode(pin, OUTPUT);
  digitalWrite(pin, LOW);
  delay(20);

  uint32_t maxCycles = microsecondsToClockCycles(1000) / 4;

  noInterrupts();
  digitalWrite(pin, HIGH);
  delayMicroseconds(30);
  pinMode(pin, INPUT_PULLUP);
  delayMicroseconds(10);

  // Sensor response: 80 us LOW then 80 us HIGH
  if (expectPulse(pin, HIGH, maxCycles) == 0xFFFFFFFFUL) { interrupts(); return -1; }
  if (expectPulse(pin, LOW, maxCycles) == 0xFFFFFFFFUL) { interrupts(); return -2; }
  if (expectPulse(pin, HIGH, maxCycles) == 0xFFFFFFFFUL) { interrupts(); return -3; }

  uint32_t cycles[80];
  for (int i = 0; i < 80; i += 2) {
    cycles[i] = expectPulse(pin, LOW, maxCycles);
    cycles[i + 1] = expectPulse(pin, HIGH, maxCycles);
  }
  interrupts();

  for (int i = 0; i < 40; i++) {
    uint32_t lowCycles = cycles[2 * i];
    uint32_t highCycles = cycles[2 * i + 1];
    if (lowCycles == 0xFFFFFFFFUL || highCycles == 0xFFFFFFFFUL) {
      return -4;
    }
    data[i / 8] <<= 1;
    if (highCycles > lowCycles) {
      data[i / 8] |= 1;
    }
  }

  uint8_t sum = (uint8_t)(data[0] + data[1] + data[2] + data[3]);
  if (data[4] != sum) {
    return -5;
  }
  return 0;
}

void setup() {
  pinMode(DHT_PIN, INPUT_PULLUP);
  pinMode(LED_OK, OUTPUT);
  pinMode(LED_HOT, OUTPUT);
  pinMode(LED_ERR, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  uint8_t d[5];
  int rc = readDht11(DHT_PIN, d);
  if (rc == 0) {
    digitalWrite(LED_OK, HIGH);
    digitalWrite(LED_ERR, LOW);
    digitalWrite(LED_HOT, d[2] >= 28 ? HIGH : LOW);
    Serial.print("DHT OK H=");
    Serial.print(d[0]);
    Serial.print(".");
    Serial.print(d[1]);
    Serial.print(" T=");
    Serial.print(d[2]);
    Serial.print(".");
    Serial.print(d[3]);
    Serial.print(" CHK=");
    Serial.println(d[4]);
  } else if (rc == -5) {
    digitalWrite(LED_OK, LOW);
    digitalWrite(LED_HOT, LOW);
    digitalWrite(LED_ERR, HIGH);
    Serial.println("DHT ERR=CHECKSUM");
  } else {
    digitalWrite(LED_OK, LOW);
    digitalWrite(LED_HOT, LOW);
    digitalWrite(LED_ERR, HIGH);
    Serial.print("DHT ERR=TIMEOUT code=");
    Serial.println(rc);
  }
  delay(1050);
}
