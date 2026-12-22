# CarbonGhost
Estimates standby "phantom" load power use and CO2 emission and its effect on global warming from a household electricity bill and user inputted data.

## Features
- Bill scanning in the browser (Tesseract.js), with manual correction
- Idle appliance estimate and unplug simulator
- CO2 by country grid factor

## Run
    python3 -m http.server 8000
Open http://localhost:8000. Internet is needed for OCR and fonts.

## Limitations
- OCR can miss values on faint or crumpled bills, so check every number.
- Standby use is an estimate from typical wattages, not a measurement.
- Grid factors are approximate. Nepal uses 0.041 kg CO2e/kWh (LowCarbonPower, 2022).

## AI bill reader (optional)
    export ANTHROPIC_API_KEY=your_key
    python3 server.py
Sends the bill image to the Anthropic API and saves values to bills/. Without it, browser OCR is used.
