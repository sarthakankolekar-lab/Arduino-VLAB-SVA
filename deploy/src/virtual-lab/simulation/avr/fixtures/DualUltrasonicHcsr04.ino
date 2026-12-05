// Two independent HC-SR04 sensors on custom non-default UNO pins:
// Sensor A: TRIG=D4, ECHO=D5 -> LED_A=D12 (<=20cm)
// Sensor B: TRIG=D6, ECHO=D7 -> LED_B=D13 (<=20cm)
const uint8_t TRIG_A = 4;
const uint8_t ECHO_A = 5;
const uint8_t TRIG_B = 6;
const uint8_t ECHO_B = 7;
const uint8_t LED_A = 12;
const uint8_t LED_B = 13;

void setup() {
  pinMode(TRIG_A, OUTPUT);
  pinMode(ECHO_A, INPUT);
  pinMode(TRIG_B, OUTPUT);
  pinMode(ECHO_B, INPUT);
  digitalWrite(TRIG_A, LOW);
  digitalWrite(TRIG_B, LOW);
  pinMode(LED_A, OUTPUT);
  pinMode(LED_B, OUTPUT);
  Serial.begin(115200);
}

unsigned long readSensorUs(uint8_t trigPin, uint8_t echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  return pulseIn(echoPin, HIGH, 20000UL);
}

void loop() {
  unsigned long durA = readSensorUs(TRIG_A, ECHO_A);
  delay(5);
  unsigned long durB = readSensorUs(TRIG_B, ECHO_B);

  unsigned long cmA = durA / 58UL;
  unsigned long cmB = durB / 58UL;

  digitalWrite(LED_A, (durA > 0UL && cmA <= 20UL) ? HIGH : LOW);
  digitalWrite(LED_B, (durB > 0UL && cmB <= 20UL) ? HIGH : LOW);

  Serial.print("A=");
  Serial.print(durA);
  Serial.print(" B=");
  Serial.println(durB);
  delay(15);
}
