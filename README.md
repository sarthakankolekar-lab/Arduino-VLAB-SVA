# Arduino Virtual Lab

**Interactive Arduino UNO R3 Hardware Explorer, Circuit Workbench & ATmega328P Virtual Lab**

[![Live Website](https://img.shields.io/badge/Live%20Website-arduino--vlab--sva.vercel.app-0EA5E9?style=flat-square&logo=vercel&logoColor=white)](https://arduino-vlab-sva.vercel.app/)
[![Frontend](https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react&logoColor=white)](#7-technology-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-1D4ED8?style=flat-square&logo=typescript&logoColor=white)](#7-technology-stack)
[![Vite](https://img.shields.io/badge/Vite-6-0284C7?style=flat-square&logo=vite&logoColor=white)](#7-technology-stack)
[![AVR8JS](https://img.shields.io/badge/Emulator-avr8js%20(ATmega328P)-38BDF8?style=flat-square)](#7-technology-stack)
[![Compiler](https://img.shields.io/badge/Compiler-Arduino%20CLI%201.6.0-0F766E?style=flat-square)](#15-code-verification-and-compilation)
[![Status](https://img.shields.io/badge/License-All%20Rights%20Reserved-334155?style=flat-square)](#26-project-ownership-and-copyright)

---

## 1. Project Title and Introduction

**Arduino Virtual Lab** (`sarthakankolekar-lab/Arduino-VLAB-SVA`) is a personal browser-based Arduino UNO R3 hardware learning and circuit simulation platform. It combines an interactive **Board Explorer** on the home page with a full **2D Virtual Lab Workbench** featuring a CodeMirror 6 Arduino C++ editor, pre-compile netlist verification, a hosted `arduino-cli` compilation service, and cycle-accurate `avr8js` ATmega328P firmware execution inside a Web Worker.

---

## 2. Project Overview

The platform is built around two primary routes:

1. **Arduino Board Explorer (`/`):** A dark-navy interactive hardware showcase featuring a studio Arduino UNO R3 board with hover/click hotspots and an optical magnifier lens for inspecting key subsystems (Digital Pins, Power Pins, ATmega328P Microcontroller, USB Type-B Port, DC Power Jack, and Analog Inputs).
2. **Arduino Virtual Lab (`/virtual-lab`):** An end-to-end electronics workbench where users place an Arduino UNO R3, breadboard, passives, outputs, sensors, and an N-channel logic-level MOSFET; route smooth jumper wires; write `.ino` sketches; verify wiring against code; compile genuine ATmega328P Intel HEX firmware via the hosted compiler backend; and execute the compiled program live against the virtual circuit.

---

## 3. Project Purpose and Objectives

- **Zero Local Toolchain Barrier:** Eliminate the need to install Arduino IDE, Arduino CLI, or AVR-GCC on a student's machine by offloading compilation to a dedicated, containerized `arduino-cli` backend.
- **Genuine Firmware Execution:** Run actual compiled ATmega328P machine code at `16 MHz` via `avr8js` rather than relying on hardcoded animations or fake outputs.
- **Verification-Gated Simulation:** Prevent unverified, shorted, or miswired circuits and broken sketches from executing by enforcing a strict four-stage unlock gate.
- **Intuitive 2.5D Workbench:** Provide Tinkercad-style live magnetic breadboard snapping, smooth Bézier jumper routing, zoom-accurate pin targeting, and a resizable split-pane code editor.

---

## 4. Live Website

- **Production Frontend:** [https://arduino-vlab-sva.vercel.app/](https://arduino-vlab-sva.vercel.app/)
- **Repository:** `sarthakankolekar-lab/Arduino-VLAB-SVA`

---

## 5. Key Features

- **Interactive Arduino UNO R3 Board Explorer** with GSAP-animated presentation, hotspot cards, and optical magnifier lens.
- **2D Hardware Workbench** with pan, cursor-centered zoom (`0.35x`–`2.4x`), `2.54 mm` (`12 px`) grid snap, rotation (`90°` steps), duplication, undo/redo history, and multi-select.
- **Tinkercad-Style Live Magnetic Breadboard Snapping** using actual terminal coordinates, valid/invalid target hole rings, overlap prevention, and invalid-drop rollback.
- **Precision Jumper Wiring** with Catmull-Rom cubic Bézier curves, zoom-compensated pin hit testing, floating terminal hover badges, editable waypoints, and color-coded wires.
- **N-Channel Logic-Level MOSFET (`IRLZ44N`)** with `G`/`D`/`S` terminals and low-side switching integrated into netlist verification and simulation.
- **Docked, Resizable CodeMirror 6 Editor** with C/C++ syntax highlighting, UNO API autocompletion, inline diagnostic markers, local draft recovery, and `.ino` file open/save/format controls.
- **4-Stage Verification & Compilation Pipeline** (`Circuit Verification → Hosted Compilation → Internal Firmware Load → Simulation Unlock`) with stale-state detection and simulation locking.
- **Cycle-Level AVR Simulation** (`16 MHz` ATmega328P) supporting digital GPIO, hardware PWM timers, ADC channels, Web Audio `tone()` buzzer output, and cycle-accurate HC-SR04 and DHT11 protocols.

---

## 6. Website Screenshots

> **Note:** Full interactive UI screenshots of the running Virtual Lab are not stored in the repository; the live interface can be viewed directly at [https://arduino-vlab-sva.vercel.app/](https://arduino-vlab-sva.vercel.app/). Below are the actual board and workbench hardware assets tracked in the repository:

| Home Board Explorer Asset | Virtual Lab UNO R3 Workbench Asset |
| :---: | :---: |
| ![Arduino UNO R3 Studio Asset](deploy/public/assets/arduino-uno-r3-studio.png) | ![Arduino UNO R3 Workbench Asset](deploy/public/assets/lab/arduino-uno-r3.png) |
| `deploy/public/assets/arduino-uno-r3-studio.png` | `deploy/public/assets/lab/arduino-uno-r3.png` |

---

## 7. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | React `19.0`, TypeScript `5.8`, React Router `7.4` |
| **Build & Styling** | Vite `6.2`, Tailwind CSS `4.1`, custom CSS design tokens, Phosphor Icons `2.1` |
| **Animations** | GSAP `3.12` (`@gsap/react`) on Home Board Explorer |
| **Code Editor** | CodeMirror 6 (`@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/lang-cpp`, `@codemirror/autocomplete`, `@codemirror/lint`, `@lezer/highlight`) |
| **MCU Emulation** | `avr8js` `0.21` running inside a dedicated Web Worker (`AvrWorker.ts`) |
| **Audio Synthesis** | Web Audio API (`BuzzerAudio.ts`) driven by measured AVR `tone()` frequencies |
| **Compiler Backend** | Node.js `22` HTTP server (`node:http`, `execFile`), `arduino-cli` `1.6.0`, `arduino:avr` `1.8.8` core |
| **Hosting & Container** | Vercel (Frontend), Render Docker Web Service (Compiler Backend) |

---

## 8. System Architecture

```mermaid
flowchart LR
  User["Student Browser (React 19 + CodeMirror 6)"] -->|"1. Build Circuit & Edit .ino"| Verifier["CircuitVerifier.ts (Netlist + Alias Check)"]
  Verifier -->|"2. Pass: POST /api/compiler/compile"| CompilerAPI["Render Docker Service (compilerServer.mjs)"]
  CompilerAPI -->|"3. FIFO Queue + execFile"| ArduinoCLI["arduino-cli 1.6.0 (arduino:avr:uno)"]
  ArduinoCLI -->|"4. Genuine Intel HEX + GCC Diagnostics"| User
  User -->|"5. Internal Parse (IntelHexLoader.ts)"| Worker["AvrWorker.ts (avr8js ATmega328P @ 16 MHz)"]
  Worker -->|"6. GPIO / PWM / ADC / Tone / Sensor Hooks"| SimEngine["SimulationEngine.ts + ComponentModels"]
  SimEngine -->|"7. Visual & Audio State"| Workbench["WorkbenchCanvas + WireOverlay + BuzzerAudio"]
```

---

## 9. Arduino Virtual Lab Workflow

The Virtual Lab enforces a strict, linear engineering workflow:

**Build Circuit → Write Arduino Code → Verify Circuit → Compile Firmware → Load Firmware → Run Simulation**

1. **Build Circuit:** Place an Arduino UNO R3, breadboard, and electronic components on the 2D workbench and connect terminals with jumper wires (or load an editable starter template: `LED Blink`, `Button → LED`, or `Ultrasonic`).
2. **Write Arduino Code:** Write or edit `.ino` code in the docked CodeMirror 6 editor. Manual `.hex` upload/import is intentionally removed from the student UI.
3. **Verify Circuit:** Clicking **Verify & Compile** first runs `verifyCircuitAndSketch()` against the live netlist and parsed sketch pin aliases. Any board, short-circuit, power/ground, pin-range, or unsupported-library error halts the pipeline before hitting the compiler server.
4. **Compile Firmware:** Valid circuits send source code to the hosted compiler service, which compiles for `arduino:avr:uno` and returns genuine Intel HEX and structured GCC line/column diagnostics.
5. **Load Firmware:** Compiled Intel HEX is parsed internally by `IntelHexLoader.ts` and loaded into the reusable `AvrWorker.ts` Web Worker.
6. **Run Simulation:** Only after all stages succeed do `Run AVR` and `Step` unlock. Editing code or modifying the circuit immediately pauses running execution and locks simulation until re-verified and re-compiled.

---

## 10. Virtual Workbench

Implemented in `WorkbenchCanvas.tsx`, `ComponentToolbar.tsx`, `SimulationToolbar.tsx`, `SimulationPanel.tsx`, and `CircuitInspectorPanel.tsx`:

- **Categorized Component Tray:** `All`, `Boards`, `Outputs`, `Sensors`, `Passives` with click-to-place and drag-and-drop ghost placement.
- **Canvas Manipulation:** Middle/background pan, cursor-anchored wheel zoom (`0.35x` to `2.4x`), `Fit` view reset, `90°` rotation (`R`), duplication (`Ctrl/Cmd+D`), deletion (`Delete`/`Backspace`), and multi-step `Undo`/`Redo` (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`).
- **Live Simulation HUD:** `Run AVR` / `Pause` / `Resume` / `Step` (`1 ms` = `16,000` cycles) / `Reset`, elapsed timer, sound mute toggle, **Sim Monitor** (live component telemetry and interactive sensor sliders), and **Netlist Inspector** (color-coded electrical nodes and diagnostics).

---

## 11. Breadboard and Magnetic Component Snapping

Implemented in `geometry.ts` (`findBreadboardSnap`), `store.ts`, `WorkbenchCanvas.tsx`, and `VirtualLabPage.tsx`:

- **Breadboard Lattice:** The 400-point breadboard uses an exact `12 px` (`2.54 mm`) pitch (`BB_COL_START = -174`, `30` columns), preserving the `24 px` center trench isolation between rows `a–e` (`busGroup: strip-top-*`) and `f–j` (`busGroup: strip-bot-*`), plus four isolated `25`-hole power/ground rails (`tp`, `tn`, `bp`, `bn`).
- **Terminal-Coordinate Snapping:** Snapping calculates alignment from actual rotated component terminal coordinates (`getWorldPins`) rather than only the body center, checking all terminals against breadboard holes.
- **Live Magnetic Preview:** While dragging from the toolbar or moving an existing breadboard component, the component snaps live to the closest valid holes with glowing cyan target rings (`valid`) at `0.55x`, `1.0x`, and `2.0x` zoom levels.
- **Validation & Rollback:** If any terminal hangs off the breadboard, lands in the center trench, or overlaps another component's terminal, red warning rings and a reason badge appear (`isValid: false`), and releasing the mouse restores the previous valid position (or cancels new placement).

---

## 12. Wiring and Circuit Connections

Implemented in `connectivity.ts`, `geometry.ts`, `WireOverlay.tsx`, and `WorkbenchCanvas.tsx`:

- **Union-Find Netlist Engine:** `analyzeCircuit()` merges connected wires, breadboard terminal strips, and power rails into `ElectricalNet` objects classified as `power-5v`, `power-3v3`, `power-vin`, `ground`, `signal`, `breadboard`, or `short`.
- **Precision Pin Targeting:** Zoom-compensated pin hit radii (`4.6`–`10.5` world px) paired with strictly closest-pin selection and a floating terminal hover badge (`Component · Pin Label`) prevent accidental mis-wiring on dense Arduino UNO headers.
- **Smooth Routing & Waypoints:** 2-point jumper wires render as natural cubic Bézier drapes, and multi-waypoint wires use smooth Catmull-Rom → cubic Bézier splines. Users can select, recolor (`red`, `black`, `yellow`, `green`, `blue`, `orange`), add/drag intermediate bends, or delete wires.
- **Calibrated UNO Pin Positions:** Header coordinates in `catalog.ts` align directly with the physical UNO R3 sockets (`AREF`–`D0`, `IOREF`–`VIN`, `A0`–`A5`).

---

## 13. Supported Electronic Components

| Component | Catalog ID | Terminals | Role & Behavior |
| :--- | :--- | :--- | :--- |
| **Arduino UNO R3** | `arduino-uno` | `D0`–`D13`, `A0`–`A5`, `5V`, `3V3`, `VIN`, `GND`, `IOREF`, `RESET`, `AREF` | ATmega328P @ `16 MHz` MCU board |
| **400-Pt Breadboard** | `breadboard` | `30×10` terminal strips + `4×25` power/GND rails | `2.54 mm` (`12 px`) solderless prototyping board |
| **LEDs (Red, Green, Blue, Yellow)** | `led-red`, `led-green`, `led-blue`, `led-yellow` | `ANODE`, `CATHODE` | Polarity-checked, PWM brightness scaling, overcurrent warning without resistor |
| **Resistor (1/4W)** | `resistor` | `LEAD_A`, `LEAD_B` | Selectable `220 Ω`, `1 kΩ`, `10 kΩ` variants |
| **Tactile Push Button** | `push-button` | `P1`, `P2`, `P3`, `P4` | `P1↔P3` & `P2↔P4` bridged; bridges `1↔2` while pressed |
| **N-Channel MOSFET (IRLZ44N)** | `mosfet` | `G` (Gate), `D` (Drain), `S` (Source) | Logic-level (`V_GS(th) = 2.0 V`) low-side switch |
| **Active Piezo Buzzer** | `buzzer` | `POS`, `NEG` | Driven by DC HIGH or AVR `tone()` frequency via Web Audio |
| **Ultrasonic Sensor (HC-SR04)** | `ultrasonic` | `VCC`, `TRIG`, `ECHO`, `GND` | Cycle-level `TRIG`/`ECHO` pulse timing (`distanceCm` slider) |
| **Flame Detector (KY-026)** | `flame-sensor` | `AO`, `GND`, `VCC`, `DO` | Analog IR level (`0–1023`) and digital flame threshold |
| **Temperature Sensor (DHT11)** | `temp-sensor` | `VCC`, `DATA`, `GND` | Cycle-level 1-wire 40-bit temperature/humidity protocol |

---

## 14. Arduino Code Editor

Implemented in `FirmwareDrawer.tsx`, `ArduinoCodeEditor.tsx`, `SketchToolbar.tsx`, `SketchUnsavedPrompt.tsx`, `arduinoTheme.ts`, and `arduinoCompletions.ts`:

- **Docked Resizable Split Layout:** On desktop/tablet (`>= 640 px`), opens as a full-height docked right pane (`540 px` default width) with a draggable left-edge divider (`380 px`–`820 px`) so the workbench remains interactive alongside the code. On mobile (`< 640 px`), adapts into a full-width bottom sheet.
- **Editor Capabilities:** C/C++ syntax highlighting, line numbers, active line highlighting, bracket matching/auto-closing, `Tab`/`Shift+Tab` indentation, Arduino UNO API autocompletion, independent undo/redo history, inline error/warning squiggles and gutter markers, `localStorage` draft persistence, and `New`, `Open`, `Save`, `Save As`, `Format`, and `Reset` actions.

---

## 15. Code Verification and Compilation

- **Pre-Compile Circuit Verification (`CircuitVerifier.ts`):**
  - Strips C/C++ comments and string literals while preserving line numbers.
  - Resolves `#define`, `const`, `constexpr`, `byte`, `uint8_t`, and `int` pin aliases (including chained aliases and `LED_BUILTIN`, `A0`–`A5`, `SDA`, `SCL`, `SS`, `MOSI`, `MISO`, `SCK`).
  - Validates UNO R3 presence, electrical short circuits, missing ground returns, sensor `VCC`/`GND`/signal wiring, MOSFET `G`/`D`/`S` connections, valid UNO digital/analog pin ranges, PWM pin warnings on `analogWrite()`, and unsupported `#include` libraries (`WiFi.h`, `Servo.h`, `LiquidCrystal.h`, `Wire.h`, `SPI.h`, `DHT.h`, `NewPing.h`, etc.).
- **Hosted Compilation (`compilerServer.mjs` + `arduinoCliCompiler.mjs`):**
  - Exposes `GET /api/compiler/health` (with a `60s` cached CLI/core check and queue metrics) and `POST /api/compiler/compile`.
  - Runs `arduino-cli` (`1.6.0`, `arduino:avr@1.8.8`, `arduino:avr:uno`) via `execFile` (`shell: false`) in isolated temporary build folders with filename sanitization, `256 KB` source cap, `30s` compile timeout, and bounded FIFO queue (`COMPILER_MAX_CONCURRENT=1`, `COMPILER_MAX_QUEUE=12`) returning `503 SERVER_BUSY` + `Retry-After: 2` on overflow.

---

## 16. Firmware Loading

- **Internal-Only Pipeline (`CompilerClient.ts` + `IntelHexLoader.ts` + `AvrBackendAdapter.ts`):**
  - Compiled Intel HEX returned from `/api/compiler/compile` is validated via `parseIntelHex()` (enforcing ATmega328P `32 KB` flash bounds and record checksums) and loaded automatically into the AVR Worker.
  - Sequential request tracking (`compileRequestSeqRef`) and snapshot fingerprinting (`sketchCode + components + wires`) discard stale in-flight compile responses if the user edits code or wiring mid-compile.
  - If a subsequent compile fails, any previously loaded firmware is preserved internally while keeping simulation locked until the current circuit and sketch pass verification and compilation.

---

## 17. Circuit Simulation Engine

Implemented across `SimulationEngine.ts`, `PinController.ts`, `AvrRunner.ts`, `AvrWorker.ts`, and `CycleProtocolHooks.ts`:

- **ATmega328P Execution:** `AvrRunner` wires `avr8js` `CPU`, `AVRIOPort` (`PORTB`, `PORTC`, `PORTD`), `AVRTimer` (`timer0`, `timer1`, `timer2`), `AVRADC`, and `AVRUSART` (`usart0`) at `16,000,000 Hz`.
- **Signal Sampling:** `PinSignalTracker` captures cycle-weighted hardware PWM (`OC0A`/`OC0B`/`OC1A`/`OC1B`/`OC2A`/`OC2B`) over a `160,000`-cycle (`10 ms`) window and measures `tone()` square-wave frequencies from output edge periods.
- **Cycle-Level Sensor Hooks:** `CycleProtocolHooks` monitors `TRIG` pulses to schedule accurate `ECHO` pulse widths for HC-SR04 and bit-bangs the 40-bit 1-wire response timing for DHT11.
- **Two-Pass Net Propagation:** `SimulationEngine` resolves Arduino pin outputs, propagates potentials through resistors, closed push buttons, and conducting MOSFETs, then evaluates every component runtime state and updates LEDs, buzzers, and diagnostics.

---

## 18. MOSFET and Other Component Models

- **N-Channel Logic-Level MOSFET (`MosfetModel.ts`):**
  - Models a logic-level MOSFET (`IRLZ44N`, `V_GS(th) = 2.0 V`) in a low-side switching topology.
  - When `Source (S)` has a path to `GND` and `V_GS >= 2.0 V`, the channel conducts (`isConducting = true`) and pulls `Drain (D)` to `GND`, energizing loads connected between `5V`/GPIO and `Drain`.
  - If `Drain` connects directly to `5V`/`3.3V` without a series load/resistor while conducting, it flags a short circuit.
- **Other Models:**
  - `LedModel.ts` checks forward voltage drop, polarity, series resistance, and PWM duty brightness (`0..1`).
  - `BuzzerModel.ts` activates on positive DC voltage or measured `toneFrequencyHz` with a valid ground return.
  - `ResistorModel.ts`, `ButtonModel.ts`, `UltrasonicModel.ts`, `FlameSensorModel.ts`, and `DHT11Model.ts` model terminal voltage/resistance and sensor outputs.
- **Model Simplifications:** Components use behavioral steady-state DC/PWM approximations rather than SPICE transient or analog `I-V` curve solving.

---

## 19. Frontend and Backend Architecture

| Responsibility | Module |
| :--- | :--- |
| **Virtual Lab Page & State Orchestration** | `deploy/src/pages/VirtualLabPage.tsx` |
| **Board Explorer Home Page** | `deploy/src/pages/HomePage.tsx`, `ArduinoBoardExplorer.tsx` |
| **Workbench Canvas & Wire Rendering** | `WorkbenchCanvas.tsx`, `WireOverlay.tsx`, `HardwareArtwork.tsx` |
| **Geometry, Snapping & Netlist** | `catalog.ts`, `geometry.ts`, `connectivity.ts`, `store.ts` |
| **Circuit Verification & Compiler Client** | `CircuitVerifier.ts`, `CompilerClient.ts`, `IntelHexLoader.ts` |
| **AVR Emulation & Worker Bridge** | `AvrBackendAdapter.ts`, `AvrRunner.ts`, `AvrWorker.ts`, `CycleProtocolHooks.ts` |
| **Compiler HTTP Server & CLI Runner** | `deploy/server/compiler/compilerServer.mjs`, `arduinoCliCompiler.mjs` |

---

## 20. Deployment Architecture

- **Frontend Hosting (Vercel):** Serves the static Vite production bundle (`deploy/`) and injects `VITE_COMPILER_API_URL` at build time so browser compilation requests target the hosted compiler origin directly.
- **Compiler Backend Hosting (Render):** Runs `deploy/server/compiler/Dockerfile` (`node:22-bookworm-slim` with `arduino-cli` `1.6.0` and `arduino:avr@1.8.8` pre-installed under the non-root `node` user), configured via root `render.yaml` (`plan: free`, `runtime: docker`, health check at `/api/compiler/health`), enforcing `ALLOWED_ORIGINS` CORS checks for `https://arduino-vlab-sva.vercel.app`.

---

## 21. Environment Configuration

Only variable names and their purposes are listed below (no secrets or credentials are stored in the repository):

| Variable | Where Used | Purpose |
| :--- | :--- | :--- |
| `VITE_COMPILER_API_URL` | Frontend build (Vercel) | Hosted compiler base origin (e.g., Render service URL) |
| `COMPILER_SERVICE_URL` | Local Vite dev/preview proxy | Local proxy target for `/api/compiler` (defaults to `http://127.0.0.1:4199`) |
| `HOST` | Compiler server | Bind interface (`127.0.0.1` locally, `0.0.0.0` in container) |
| `PORT` | Compiler server | HTTP listen port (default `4199`) |
| `ALLOWED_ORIGINS` | Compiler server | Comma-separated CORS allowlist of permitted frontend origins |
| `COMPILER_MAX_CONCURRENT` | Compiler server | Maximum simultaneous `arduino-cli` processes (default `1`) |
| `COMPILER_MAX_QUEUE` | Compiler server | Maximum FIFO wait queue depth before returning `503 SERVER_BUSY` (default `12`) |

---

## 22. Project Folder Structure

```text
Arduino-VLAB-SVA/
├── .gitignore
├── README.md
├── render.yaml                             # Root Render Blueprint (Docker compiler service)
└── deploy/
    ├── .env.example                        # Environment variable reference
    ├── .gitignore
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── render.yaml
    ├── tsconfig.json
    ├── vite.config.ts
    ├── public/
    │   └── assets/
    │       ├── arduino-uno-r3-studio.png
    │       ├── studio-grain.png
    │       └── lab/
    │           └── arduino-uno-r3.png
    ├── server/
    │   └── compiler/
    │       ├── .dockerignore
    │       ├── Dockerfile
    │       ├── README.md
    │       ├── arduinoCliCompiler.mjs
    │       ├── compilerServer.mjs
    │       ├── docker-compose.yml
    │       └── render.yaml
    └── src/
        ├── App.tsx
        ├── index.css
        ├── main.tsx
        ├── components/
        │   ├── ArduinoBoardExplorer.tsx
        │   └── Navbar.tsx
        ├── data/
        │   └── boardHotspots.ts
        ├── pages/
        │   ├── HomePage.tsx
        │   └── VirtualLabPage.tsx
        ├── styles/
        │   ├── tokens.css
        │   └── virtual-lab.css
        └── virtual-lab/
            ├── catalog.ts
            ├── connectivity.ts
            ├── geometry.ts
            ├── store.ts
            ├── types.ts
            ├── components/
            │   ├── CircuitInspectorPanel.tsx
            │   ├── ComponentToolbar.tsx
            │   ├── HardwareArtwork.tsx
            │   ├── SimulationPanel.tsx
            │   ├── SimulationToolbar.tsx
            │   ├── WireOverlay.tsx
            │   ├── WorkbenchCanvas.tsx
            │   └── firmware/
            │       ├── ArduinoCodeEditor.tsx
            │       ├── CompilerOutputPanel.tsx
            │       ├── FirmwareDrawer.tsx
            │       ├── SketchToolbar.tsx
            │       └── SketchUnsavedPrompt.tsx
            └── simulation/
                ├── BuzzerAudio.ts
                ├── ComponentModels.ts
                ├── PinController.ts
                ├── SimulationEngine.ts
                ├── SimulationState.ts
                ├── SimulationTypes.ts
                ├── models/
                │   ├── ButtonModel.ts
                │   ├── BuzzerModel.ts
                │   ├── DHT11Model.ts
                │   ├── FlameSensorModel.ts
                │   ├── LedModel.ts
                │   ├── MosfetModel.ts
                │   ├── ResistorModel.ts
                │   └── UltrasonicModel.ts
                └── avr/
                    ├── AvrBackendAdapter.ts
                    ├── AvrRunner.ts
                    ├── AvrWorker.ts
                    ├── AvrWorkerClient.ts
                    ├── AvrWorkerTypes.ts
                    ├── CircuitCompatibility.ts
                    ├── CircuitVerifier.ts
                    ├── CompilerClient.ts
                    ├── CycleProtocolHooks.ts
                    ├── FirmwareTypes.ts
                    ├── IntelHexLoader.ts
                    ├── PinMapUno.ts
                    ├── SketchTypes.ts
                    ├── editor/
                    └── fixtures/
```

---

## 23. Technical Challenges and Implementation Highlights

- **Preventing `arduino-cli` Subprocess Contention:** Load testing showed that spawning `arduino-cli` health checks on every poll or running multiple concurrent compiles caused lock contention and timeouts. Caching `/api/compiler/health` for `60s` and serializing `COMPILER_MAX_CONCURRENT=1` with a bounded FIFO queue stabilized compilation times (`~2.9s` warm average).
- **Windows GCC Diagnostic Parsing:** GCC error paths on Windows include a drive-letter colon (`C:\...\Sketch.ino:4:3:`), which initially broke standard `file:line:col` regexes. Updating `parseGccDiagnostics` to handle optional `[A-Za-z]:` prefixes restored accurate line/column editor markers.
- **Zero-Drift UNO R3 Pin Calibration:** Adjusted `ARDUINO_PINS` header offsets in `catalog.ts` to skip unmapped `SCL`/`SDA` and `NC` header sockets on the photorealistic UNO R3 asset so every wire boots cleanly onto its exact physical socket.
- **Stale Compile Race Prevention:** Using both a monotonic request sequence counter and a combined `(sketchCode + components + wires)` snapshot key ensures delayed network responses never unlock simulation for modified circuits or sketches.

---

## 24. Current Limitations

- **Serial Monitor UI Pending:** Sketches using `Serial.begin()` / `Serial.print()` compile and execute on the virtual ATmega328P, but Serial Monitor output is not yet displayed in the Virtual Lab UI.
- **Unsupported External Libraries & Peripherals:** Only the core `arduino:avr` (`1.8.8`) toolchain is installed on the compiler server; external libraries such as `Servo.h`, `LiquidCrystal.h`, `Wire.h`, `SPI.h`, `WiFi.h`, `DHT.h`, and `NewPing.h` are not supported (HC-SR04 and DHT11 work via direct `pulseIn`/digital timing sketches).
- **Simplified Electrical & Component Physics:** Simulation models steady-state DC/PWM behavior and ideal logic-level MOSFET switching (`V_GS(th) = 2.0 V`) rather than full SPICE analog transient solving, inductive flyback, or thermal limits.
- **Free-Tier Compiler Cold Start & Throughput:** A single `COMPILER_MAX_CONCURRENT=1` Render free-tier container may experience an initial cold-start wake delay and processes queued bursts sequentially rather than serving 60+ simultaneous compiles instantaneously without horizontal scaling.

---

## 25. Future Development Roadmap

- **Serial Monitor Panel:** Stream `AVRUSART` (`usart0`) TX/RX data from `AvrRunner.ts` to a live Serial Monitor drawer in the Virtual Lab.
- **Expanded Component Library:** Potentiometer, servo motor, I2C character LCD (`16×2`), and RGB LED support.
- **Horizontal Compiler Scaling:** Multi-replica compiler worker pool for concurrent classroom-scale bursts.

---

## 26. Project Ownership and Copyright

© 2026. All Rights Reserved.

This project and its contents are the intellectual property of the project owner. No permission is granted to copy, reproduce, modify, distribute, publish, or commercially use any part of this project without prior written permission from the owner.
