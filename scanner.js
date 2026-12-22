const TONS_CO2_PER_CAR = 4.6;

const FALLBACK_GRID_FACTORS = [
  { label: "Global Baseline", factor: 0.40 },
  { label: "Nepal — Hydro-dominant", factor: 0.041 },
  { label: "India", factor: 0.71 },
  { label: "United States", factor: 0.39 },
  { label: "United Kingdom", factor: 0.21 },
  { label: "European Union", factor: 0.25 },
  { label: "China", factor: 0.56 },
  { label: "Australia", factor: 0.62 },
  { label: "Japan", factor: 0.46 }
];

const APPLIANCES = [
  { id: "tv", name: "Smart TV", emoji: "📺", watts: 2, hours: 18, defQty: 1 },
  { id: "router", name: "Wi-Fi Router", emoji: "📶", watts: 8, hours: 24, defQty: 0 },
  { id: "settop", name: "Set-Top Box", emoji: "📡", watts: 10, hours: 18, defQty: 1 },
  { id: "microwave", name: "Microwave", emoji: "🍿", watts: 2, hours: 23, defQty: 1 },
  { id: "desktop", name: "Desktop PC", emoji: "🖥️", watts: 5, hours: 16, defQty: 1 },
  { id: "chargers", name: "Phone Chargers", emoji: "🔌", watts: 0.5, hours: 20, defQty: 2 },
  { id: "ac", name: "AC on Standby", emoji: "❄️", watts: 2, hours: 18, defQty: 1 },
  { id: "console", name: "Gaming Console", emoji: "🎮", watts: 10, hours: 20, defQty: 0 },
  { id: "speakers", name: "Speakers", emoji: "🔊", watts: 3, hours: 18, defQty: 0 },
  { id: "laptop", name: "Laptop Charger", emoji: "💻", watts: 1, hours: 18, defQty: 0 },
  { id: "monitor", name: "Monitor", emoji: "🖵", watts: 1, hours: 16, defQty: 0 },
  { id: "printer", name: "Printer", emoji: "🖨️", watts: 3, hours: 23, defQty: 0 },
  { id: "ricecooker", name: "Digital Rice Cooker", emoji: "🍚", watts: 2, hours: 22, defQty: 0 }
];

const defaultState = {
  currency: "$",
  countryLabel: "Global Baseline",
  co2Factor: 0.40,
  kwh: 240,
  bill: 43.20,
  rate: 0.18,
  billDetails: {
    period: "",
    billingDays: "",
    previousReading: "",
    currentReading: "",
    meterMultiplier: "",
    recordedDemand: "",
    billableDemand: "",
    energyCharges: "",
    demandCharges: "",
    minimumCharges: "",
    taxes: "",
    subsidy: "",
    arrears: "",
    otherCharges: "",
    meterRent: "",
    currentAmount: "",
    vatFreeAmount: ""
  },
  qty: Object.fromEntries(APPLIANCES.map(a => [a.id, a.defQty])),
  unplugged: Object.fromEntries(APPLIANCES.map(a => [a.id, false]))
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem("carbonGhostScanner"));
    if (!saved) return structuredClone(defaultState);
    return {
      ...structuredClone(defaultState),
      ...saved,
      billDetails: structuredClone(defaultState.billDetails),
      qty: { ...defaultState.qty, ...(saved.qty || {}) },
      unplugged: { ...defaultState.unplugged, ...(saved.unplugged || {}) }
    };
  } catch {
    return structuredClone(defaultState);
  }
}

const state = loadState();

function convertDevanagariDigits(value) {
  const devanagari = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
  return String(value).replace(/[०-९]/g, digit => String(devanagari.indexOf(digit)));
}

function parseOcrNumber(value) {
  if (value === null || value === undefined) return null;
  let normalized = convertDevanagariDigits(value).replace(/\s/g, "").replace(/[^\d,.-]/g, "");
  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");
  if (comma !== -1 && dot !== -1) {
    const decimalSeparator = comma > dot ? "," : ".";
    const groupingSeparator = decimalSeparator === "," ? "." : ",";
    normalized = normalized.replaceAll(groupingSeparator, "");
    if (decimalSeparator === ",") normalized = normalized.replace(",", ".");
  } else if (comma !== -1) {
    const tailLength = normalized.length - comma - 1;
    normalized = tailLength > 0 && tailLength <= 2
      ? normalized.replace(",", ".")
      : normalized.replaceAll(",", "");
  } else if ((normalized.match(/\./g) || []).length > 1) {
    const lastDot = normalized.lastIndexOf(".");
    normalized = normalized.slice(0, lastDot).replaceAll(".", "") + normalized.slice(lastDot);
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function calculateNeaUnits(present, previous, multiplier) {
  if (![present, previous, multiplier].every(Number.isFinite) || multiplier <= 0) return null;
  return (present - previous) * multiplier;
}

function billUnitsOrMeterDifference(units, present, previous) {
  if (Number.isFinite(units)) return units;
  if (!Number.isFinite(present) || !Number.isFinite(previous) || present < previous) return null;
  return present - previous;
}

function standbyKwh(watts, hoursPerDay, days) {
  if (![watts, hoursPerDay, days].every(Number.isFinite) || watts < 0 || hoursPerDay < 0 || days < 0) return null;
  return watts * hoursPerDay * days / 1000;
}

function calculateCo2Kg(unitsKwh, gridFactor) {
  if (!Number.isFinite(unitsKwh) || !Number.isFinite(gridFactor) || unitsKwh < 0 || gridFactor < 0) return null;
  return unitsKwh * gridFactor;
}

function extractBillValues(text, ocrLines = null) {
  const normalizedText = convertDevanagariDigits(text);
  const readLabeledNumber = (label, options = {}) => {
    const matcher = new RegExp(
      `^\\s*(?:${label})\\s*[:#]?\\s*(?:NPR|Rs\\.?|[₹$])?`,
      "i"
    );
    const lines = ocrLines || normalizedText.split("\n").map(line => ({ text: line, words: [] }));
    const matchedLine = lines.find(line => matcher.test(convertDevanagariDigits(line.text)));
    if (!matchedLine) return null;
    const lineText = convertDevanagariDigits(matchedLine.text);
    const labelMatch = lineText.match(matcher);
    const tail = lineText.slice(labelMatch[0].length);
    const numberMatches = [...tail.matchAll(/-?\d[\d,.]*(?:\s+\d{1,2})?/g)];
    if (!numberMatches.length) return null;
    const selected = options.last ? numberMatches[numberMatches.length - 1] : numberMatches[0];
    const value = parseOcrNumber(selected[0]);
    if (value === null) return null;

    if (ocrLines && options.minConfidence) {
      const numberWords = (matchedLine.words || []).filter(word => /^[+-]?\d[\d,.]*$/.test(word.text));
      const numericWord = options.last ? numberWords[numberWords.length - 1] : numberWords[0];
      if (!numericWord || numericWord.confidence < options.minConfidence) return null;
    }
    return value;
  };
  const periodMatch = normalizedText.match(/bill[ \t]*(?:mth|month)(?:[ \t]*&[ \t]*year)?[ \t]*[:#-]?[ \t]*([A-Z]{3}[ \t]*[-/ ]?[ \t]*\d{4})/i);
  return {
    period: periodMatch ? periodMatch[1].replace(/\s+/g, "").toUpperCase() : "",
    kwh: readLabeledNumber("U[NM]ITS", { minConfidence: 50 }),
    amount: readLabeledNumber("(?:[BE]ILL[ \\t]*AMOUNT|ELLL[ \\t]+[AHR]?MOUNT)", {
      last: true,
      minConfidence: 55
    }),
    billingDays: readLabeledNumber("(?:billing|bill)[ \\t]*(?:period|days)|(?:days)[ \\t]*(?:in)?[ \\t]*(?:period|billing)"),
    previousReading: readLabeledNumber("PRE[VY][ \\t]*RDG", { minConfidence: 70 }),
    currentReading: readLabeledNumber("(?:PRES|FRES|FES)[ \\t]*RDG", { minConfidence: 70 }),
    meterMultiplier: readLabeledNumber("M[FI]", { minConfidence: 70 }),
    recordedDemand: readLabeledNumber("RECORDED[ \\t]*DMD", { minConfidence: 70 }),
    billableDemand: readLabeledNumber("BILLABLE[ \\t]*DMD", { minConfidence: 70 }),
    energyCharges: readLabeledNumber("ENERGY[ \\t]*CHGS?", { minConfidence: 70 }),
    demandCharges: readLabeledNumber("DEMAND[ \\t]*CHGS?", { minConfidence: 70 }),
    minimumCharges: readLabeledNumber("MINIMUM[ \\t]*CHGS?", { minConfidence: 70 }),
    taxes: readLabeledNumber("(?:VAT|UAT)[ \\t]*AMT", { minConfidence: 70 }),
    subsidy: readLabeledNumber("SUBSIDY[ \\t]*CHGS?", { minConfidence: 70 }),
    arrears: readLabeledNumber("ARREARS[ \\t]*AMT", { minConfidence: 70 }),
    otherCharges: readLabeledNumber("OTHER[ \\t]*CHGS?", { minConfidence: 70 }),
    meterRent: readLabeledNumber("MTR[ \\t]*RENT[ \\t]*AMT", { minConfidence: 70 }),
    currentAmount: readLabeledNumber("CURRENT[ \\t]*(?:AMT|ART)", { last: true, minConfidence: 70 }),
    vatFreeAmount: readLabeledNumber("(?:VAT|UAT)[ \\t]*FREE[ \\t]*AMT(?:[ \\t]*\\([^)]*\\))?", {
      last: true,
      minConfidence: 70
    })
  };
}

function runSelfTests() {
  const tests = [];
  const check = (name, actual, expected) => {
    const passed = actual !== null && Math.abs(actual - expected) < 1e-9;
    tests.push({ name, passed, actual, expected });
  };

  check("Devanagari digits", parseOcrNumber("१०,५३१"), 10531);
  check("Commas and decimals", parseOcrNumber("1,63.5"), 163.5);
  check("Decimal comma", parseOcrNumber("1.234,50"), 1234.5);
  check("NEA units formula", calculateNeaUnits(10531, 10368, 1), 163);
  check("Units fallback from meter readings", billUnitsOrMeterDifference(null, 10531, 10368), 163);
  check("Standby kWh formula", standbyKwh(100, 5, 30), 15);
  check("CO2 formula", calculateCo2Kg(163, 0.005), 0.815);
  const sampleBill = extractBillValues(
    "PRES RDG: 10,531\nPREV RDG: 10,368\nUNITS: 163\nMF: 1.00\nBILL AMOUNT: 1,562.40"
  );
  check("NEA present reading", sampleBill.currentReading, 10531);
  check("NEA previous reading", sampleBill.previousReading, 10368);
  check("NEA units label", sampleBill.kwh, 163);
  check("NEA MF label", sampleBill.meterMultiplier, 1);
  check("NEA bill amount", sampleBill.amount, 1562.4);
  const ocrVariant = extractBillValues(
    "FRES RDG: 10531\nPREY RDG: 10368\nUMITS: 163\nMI: 1.00\nEILL AMOUNT: 1,562.40"
  );
  check("Common OCR label variants", ocrVariant.currentReading, 10531);
  check("OCR bill amount with grouping", ocrVariant.amount, 1562.4);
  tests.push({
    name: "Unrecognized reading remains empty",
    passed: extractBillValues("PRES RDG: unreadable").currentReading === null,
    actual: extractBillValues("PRES RDG: unreadable").currentReading,
    expected: null
  });

  return tests;
}

window.CarbonGhost = {
  convertDevanagariDigits,
  parseOcrNumber,
  calculateNeaUnits,
  billUnitsOrMeterDifference,
  standbyKwh,
  calculateCo2Kg,
  extractBillValues,
  runSelfTests
};

console.table(runSelfTests());

function calculateBillConsistency(state) {
  const details = state.billDetails || {};
  const messages = [];
  let level = "valid";

  const addMessage = (nextLevel, message) => {
    if (nextLevel === "error") level = "error";
    else if (nextLevel === "warning" && level !== "error") level = "warning";
    messages.push(message);
  };

  const previous = Number(details.previousReading);
  const current = Number(details.currentReading);
  const multiplier = Number(details.meterMultiplier);
  if (details.previousReading !== "" && details.currentReading !== ""
    && Number.isFinite(previous) && Number.isFinite(current)) {
    const difference = current - previous;
    if (difference < 0) {
      addMessage("error", "The current meter reading is lower than the previous reading.");
    } else if (details.meterMultiplier !== "" && Number.isFinite(multiplier) && multiplier > 0) {
      const calculatedUnits = calculateNeaUnits(current, previous, multiplier);
      if (calculatedUnits === null) {
        addMessage("warning", "MF must be a positive number.");
      } else if (Math.abs(calculatedUnits - state.kwh) <= Math.max(1, state.kwh * 0.01)) {
        messages.push(`NEA check passed: (${current.toFixed(0)} − ${previous.toFixed(0)}) × ${multiplier} = ${calculatedUnits.toFixed(1)} units.`);
      } else {
        addMessage("warning", `NEA mismatch: (${current.toFixed(0)} − ${previous.toFixed(0)}) × ${multiplier} = ${calculatedUnits.toFixed(1)} units, but the bill reports ${state.kwh.toFixed(1)} kWh.`);
      }
    } else {
      const tolerance = Math.max(2, state.kwh * 0.02);
      if (Math.abs(difference - state.kwh) <= tolerance) {
        messages.push(`Meter readings are consistent: ${difference.toFixed(0)} units match the billed ${state.kwh.toFixed(0)} kWh.`);
      } else {
        addMessage("warning", `Meter readings imply ${difference.toFixed(0)} units, but the bill reports ${state.kwh.toFixed(0)} kWh.`);
      }
    }
  }

  const days = Number(details.billingDays);
  if (details.billingDays !== "" && Number.isFinite(days) && days > 0) {
    messages.push(`Average daily use is ${(state.kwh / days).toFixed(1)} kWh over ${days.toFixed(0)} days.`);
  } else if (details.billingDays !== "") {
    addMessage("warning", "Billing days must be a positive number.");
  }

  const chargeKeys = ["energyCharges", "demandCharges", "minimumCharges", "taxes", "subsidy", "arrears", "otherCharges"];
  const populatedCharges = chargeKeys.filter(key =>
    details[key] !== "" && details[key] !== undefined && Number.isFinite(Number(details[key]))
  );
  if (populatedCharges.length >= 2) {
    const values = Object.fromEntries(chargeKeys.map(key => [key, Number(details[key] || 0)]));
    const calculatedTotal = values.energyCharges + values.demandCharges + values.minimumCharges
      + values.taxes - values.subsidy + values.arrears + values.otherCharges;
    const totalProvided = Number.isFinite(state.bill) && state.bill > 0;
    if (totalProvided && Number.isFinite(calculatedTotal)) {
      const tolerance = Math.max(1, state.bill * 0.01);
      if (Math.abs(calculatedTotal - state.bill) <= tolerance) {
        messages.push(`Charge components are consistent with the ${fmtMoney(state.bill)} bill total.`);
      } else {
        addMessage("warning", `Charge components add to ${fmtMoney(calculatedTotal)}, not the ${fmtMoney(state.bill)} bill total.`);
      }
    }
  }

  if (state.kwh > 0 && state.bill > 0) {
    const effectiveRate = state.bill / state.kwh;
    if (!Number.isFinite(effectiveRate) || effectiveRate <= 0) {
      addMessage("error", "The bill amount or kWh consumption is invalid.");
    } else {
      messages.push(`Effective all-in rate is ${fmtMoney(effectiveRate)} per kWh.`);
    }
  }

  if (!messages.length) {
    return {
      level: "missing",
      messages: ["Enter the meter readings or billing details to run consistency checks."]
    };
  }
  return { level, messages };
}

function initNavbar() {
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const navLinks = document.getElementById("navLinks");
  if (!mobileMenuBtn || !navLinks) return;

  mobileMenuBtn.addEventListener("click", () => navLinks.classList.toggle("open"));
  navLinks.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => navLinks.classList.remove("open"));
  });
}

function saveState() {
  const safeState = {
    ...state,
    billDetails: structuredClone(defaultState.billDetails)
  };
  localStorage.setItem("carbonGhostScanner", JSON.stringify(safeState));
}

const fmtMoney = n => `${state.currency}${n.toFixed(2)}`;
const deviceKwh = (a, q) => (a.watts * a.hours * 30 * Math.max(0, q)) / 1000;
const totalStandby = () => APPLIANCES.reduce((sum, a) => sum + deviceKwh(a, state.qty[a.id]), 0);
const savedStandby = () => APPLIANCES.reduce((sum, a) => sum + (state.unplugged[a.id] ? deviceKwh(a, state.qty[a.id]) : 0), 0);

function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove("show"), 2200);
}

function stepHeader(activeStep) {
  document.querySelectorAll("[data-page-step]").forEach(button => {
    const step = Number(button.dataset.pageStep);
    button.classList.toggle("active", step === activeStep);
    button.classList.toggle("completed", step < activeStep);
  });
}

function initBillPage() {
  stepHeader(1);

  const countrySelect = document.getElementById("countrySelect");
  const currencySelect = document.getElementById("currencySelect");
  const inputKwh = document.getElementById("inputKwh");
  const inputBill = document.getElementById("inputBill");
  const inputRate = document.getElementById("inputRate");
  const billPrefix = document.getElementById("billPrefix");
  const ratePrefix = document.getElementById("ratePrefix");
  const footerBillText = document.getElementById("footerBillText");
  const scanNotice = document.getElementById("scanNotice");
  const ocrDetails = document.getElementById("ocrDetails");
  const ocrText = document.getElementById("ocrText");
  const billBreakdown = document.querySelector(".bill-breakdown");
  const billDetailFields = {
    period: document.getElementById("billPeriod"),
    billingDays: document.getElementById("billingDays"),
    previousReading: document.getElementById("previousReading"),
    currentReading: document.getElementById("currentReading"),
    meterMultiplier: document.getElementById("meterMultiplier"),
    recordedDemand: document.getElementById("recordedDemand"),
    billableDemand: document.getElementById("billableDemand"),
    energyCharges: document.getElementById("energyCharges"),
    demandCharges: document.getElementById("demandCharges"),
    minimumCharges: document.getElementById("minimumCharges"),
    taxes: document.getElementById("taxes"),
    subsidy: document.getElementById("subsidy"),
    arrears: document.getElementById("arrears"),
    otherCharges: document.getElementById("otherCharges"),
    meterRent: document.getElementById("meterRent"),
    currentAmount: document.getElementById("currentAmount"),
    vatFreeAmount: document.getElementById("vatFreeAmount")
  };
  const insightValues = {
    effectiveRate: document.getElementById("insightEffectiveRate"),
    emissions: document.getElementById("insightEmissions"),
    dailyUsage: document.getElementById("insightDailyUsage"),
    emissionNote: document.getElementById("emissionNote"),
    readingCheck: document.getElementById("readingCheck")
  };
  let unitsFromMeterReadings = false;

  fetch("data.json")
    .then(response => {
      if (!response.ok) throw new Error("Could not load data.json");
      return response.json();
    })
    .then(data => {
      if (!Array.isArray(data.gridFactors)) throw new Error("Invalid grid factor data");
      populateGridFactors(data.gridFactors);
    })
    .catch(() => populateGridFactors(FALLBACK_GRID_FACTORS));

  function populateGridFactors(options) {
    countrySelect.replaceChildren();
    options.forEach(item => {
      const option = document.createElement("option");
      option.value = String(item.factor);
      option.textContent = `${item.label} (${item.factor} kg CO₂/kWh)`;
      countrySelect.appendChild(option);
    });
    countrySelect.value = String(state.co2Factor);
  }

  countrySelect.value = String(state.co2Factor);
  currencySelect.value = state.currency;
  inputKwh.value = state.kwh;
  inputBill.value = state.bill.toFixed(2);
  inputRate.value = state.rate.toFixed(3);
  billPrefix.textContent = state.currency.trim() === "NPR" ? "Rs" : state.currency;
  ratePrefix.textContent = state.currency.trim() === "NPR" ? "Rs" : state.currency;
  Object.entries(billDetailFields).forEach(([key, input]) => {
    input.value = state.billDetails[key] ?? "";
    input.addEventListener("input", () => {
      state.billDetails[key] = input.value;
      if (key === "previousReading" || key === "currentReading") applyMeterUnitFallback();
      update();
    });
  });

  function update() {
    footerBillText.textContent = `${state.kwh.toFixed(0)} kWh · ${fmtMoney(state.bill)}`;
    renderBillInsights();
    saveState();
  }

  function applyMeterUnitFallback() {
    if (inputKwh.value !== "" && !unitsFromMeterReadings) return;
    if (state.billDetails.currentReading === "" || state.billDetails.previousReading === "") {
      state.kwh = 0;
      inputKwh.value = "";
      unitsFromMeterReadings = true;
      state.rate = 0;
      inputRate.value = state.rate.toFixed(3);
      return;
    }
    const derivedUnits = billUnitsOrMeterDifference(
      null,
      Number(state.billDetails.currentReading),
      Number(state.billDetails.previousReading)
    );
    if (derivedUnits === null) {
      state.kwh = 0;
      inputKwh.value = "";
      unitsFromMeterReadings = true;
    } else {
      state.kwh = derivedUnits;
      inputKwh.value = String(derivedUnits);
      unitsFromMeterReadings = true;
    }
    state.rate = state.kwh > 0 ? state.bill / state.kwh : 0;
    inputRate.value = state.rate.toFixed(3);
  }

  function renderBillInsights() {
    const days = Number(state.billDetails.billingDays);
    insightValues.effectiveRate.textContent = state.kwh > 0
      ? `${fmtMoney(state.bill / state.kwh)} / kWh`
      : "Enter consumption";
    const emissions = calculateCo2Kg(state.kwh, state.co2Factor);
    insightValues.emissions.textContent = emissions === null
      ? "Enter billed units"
      : `${emissions.toFixed(2)} kg CO₂`;
    insightValues.dailyUsage.textContent = days > 0
      ? `${(state.kwh / days).toFixed(1)} kWh / day`
      : "Add billing days";
    insightValues.emissionNote.textContent =
      `Estimate using ${state.countryLabel} (${state.co2Factor} kg CO₂/kWh); actual grid emissions vary.`;

    const consistency = calculateBillConsistency(state);
    insightValues.readingCheck.textContent = consistency.messages.join(" ");
    insightValues.readingCheck.classList.toggle("warning", consistency.level !== "valid");
  }

  function clearBillDetails() {
    Object.entries(billDetailFields).forEach(([key, input]) => {
      input.value = "";
      state.billDetails[key] = "";
    });
  }

  countrySelect.addEventListener("change", () => {
    state.co2Factor = parseFloat(countrySelect.value);
    state.countryLabel = countrySelect.options[countrySelect.selectedIndex].text.split(" (")[0];
    update();
  });

  currencySelect.addEventListener("change", () => {
    state.currency = currencySelect.value;
    const prefix = state.currency.trim() === "NPR" ? "Rs" : state.currency;
    billPrefix.textContent = prefix;
    ratePrefix.textContent = prefix;
    update();
  });

  inputKwh.addEventListener("input", () => {
    const value = parseFloat(inputKwh.value);
    if (value > 0) {
      state.kwh = value;
      unitsFromMeterReadings = false;
      state.rate = state.bill / state.kwh;
      inputRate.value = state.rate.toFixed(3);
      update();
    } else if (inputKwh.value === "") {
      unitsFromMeterReadings = true;
      applyMeterUnitFallback();
      update();
    }
  });

  inputBill.addEventListener("input", () => {
    const value = parseFloat(inputBill.value);
    if (value > 0) {
      state.bill = value;
      state.rate = state.bill / state.kwh;
      inputRate.value = state.rate.toFixed(3);
      update();
    }
  });

  inputRate.addEventListener("input", () => {
    const value = parseFloat(inputRate.value);
    if (value > 0) {
      state.rate = value;
      state.bill = state.kwh * state.rate;
      inputBill.value = state.bill.toFixed(2);
      update();
    }
  });

  document.getElementById("trySampleBtn").addEventListener("click", () => {
    state.currency = "$";
    state.kwh = 240;
    state.bill = 43.20;
    state.rate = 0.18;
    unitsFromMeterReadings = false;
    clearBillDetails();
    currencySelect.value = "$";
    inputKwh.value = "240";
    inputBill.value = "43.20";
    inputRate.value = "0.180";
    billPrefix.textContent = "$";
    ratePrefix.textContent = "$";
    scanNotice.textContent = "✓ Sample bill loaded: 240 kWh · $43.20 ($0.18/kWh).";
    scanNotice.classList.add("visible");
    update();
    showToast("Sample bill loaded!");
  });

  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("billFileInput");
  const previewWrap = document.getElementById("billPreviewWrap");
  const previewImg = document.getElementById("billPreviewImg");

  dropZone.addEventListener("click", () => fileInput.click());
  dropZone.addEventListener("dragover", event => {
    event.preventDefault();
    dropZone.classList.add("dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", event => {
    event.preventDefault();
    dropZone.classList.remove("dragover");
    if (event.dataTransfer.files[0]) loadBillFile(event.dataTransfer.files[0]);
  });
  fileInput.addEventListener("change", event => {
    if (event.target.files[0]) loadBillFile(event.target.files[0]);
  });

  async function loadBillFile(file) {
    inputKwh.value = "";
    inputBill.value = "";
    inputRate.value = "";
    state.kwh = 0;
    state.bill = 0;
    state.rate = 0;
    unitsFromMeterReadings = false;
    clearBillDetails();
    previewWrap.style.display = "none";
    previewImg.removeAttribute("src");
    ocrDetails.hidden = true;
    ocrText.textContent = "";
    billBreakdown.open = true;
    update();
    if (!file.type.startsWith("image/")) {
      scanNotice.textContent = "This file is not an image. Choose a JPG, PNG, or other image file.";
      scanNotice.classList.add("visible");
      showToast("Please upload an image file.");
      return;
    }
    scanNotice.textContent = "Preparing a new bill image…";
    scanNotice.classList.add("visible");
    const reader = new FileReader();
    reader.onload = event => {
      previewImg.src = event.target.result;
      previewWrap.style.display = "block";
    };
    reader.onerror = () => {
      scanNotice.textContent = "The selected image could not be read. Try another image.";
      scanNotice.classList.add("visible");
    };
    reader.readAsDataURL(file);

    if (await readWithAi(file)) return;

    if (typeof Tesseract === "undefined") {
      scanNotice.textContent = "OCR library could not load. Please enter values manually.";
      scanNotice.classList.add("visible");
      return;
    }

    try {
      scanNotice.textContent = "Enhancing bill image for clearer text…";
      scanNotice.classList.add("visible");
      const image = await createImageBitmap(file);
      const maxDimension = Math.max(image.width, image.height);
      const scale = Math.min(2, 2600 / maxDimension);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        image.close();
        throw new Error("Could not prepare the bill image.");
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();

      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < imageData.data.length; i += 4) {
        const gray = 0.299 * imageData.data[i] + 0.587 * imageData.data[i + 1] + 0.114 * imageData.data[i + 2];
        const contrast = Math.max(0, Math.min(255, (gray - 128) * 1.6 + 128));
        imageData.data[i] = contrast;
        imageData.data[i + 1] = contrast;
        imageData.data[i + 2] = contrast;
      }
      context.putImageData(imageData, 0, 0);

      const worker = await Tesseract.createWorker("eng", 1, {
        logger: message => {
          if (message.status === "recognizing text") {
            scanNotice.textContent = `Reading bill text… ${Math.round(message.progress * 100)}%`;
          }
        }
      });
      let candidates;
      try {
        candidates = [];
        const scans = [{ canvas, modes: ["6"] }];
        if (canvas.height > canvas.width * 1.3) {
          const cropTop = Math.round(canvas.height * 0.4);
          const receiptBody = document.createElement("canvas");
          receiptBody.width = canvas.width;
          receiptBody.height = canvas.height - cropTop;
          const receiptContext = receiptBody.getContext("2d");
          if (!receiptContext) throw new Error("Could not prepare the bill detail crop.");
          receiptContext.drawImage(
            canvas,
            0, cropTop, canvas.width, receiptBody.height,
            0, 0, receiptBody.width, receiptBody.height
          );
          scans.push({ canvas: receiptBody, modes: ["4"] });
        }
        for (const scan of scans) {
          for (const pageSegMode of scan.modes) {
            await worker.setParameters({
              tessedit_pageseg_mode: pageSegMode,
              preserve_interword_spaces: "1",
              user_defined_dpi: "300"
            });
            const result = await worker.recognize(scan.canvas);
            const text = result.data.text.replace(/\r/g, "");
            const values = extractBillValues(text, result.data.lines);
            candidates.push({
              text,
              confidence: result.data.confidence,
              ...values
            });
          }
        }
      } finally {
        await worker.terminate();
      }

      const best = candidates.reduce((selected, candidate) => {
        const score = item => {
          const extractedFields = Object.entries(item)
            .filter(([key, value]) => key !== "text" && key !== "confidence" && value !== null && value !== "")
            .length;
          const meterUnits = calculateNeaUnits(item.currentReading, item.previousReading, item.meterMultiplier);
          const unitsMatch = meterUnits !== null && item.kwh !== null
            && Math.abs(meterUnits - item.kwh) <= 1;
          return item.confidence + extractedFields * 10 + (item.kwh ? 25 : 0)
            + (item.amount ? 25 : 0) + (unitsMatch ? 40 : 0);
        };
        return score(candidate) > score(selected) ? candidate : selected;
      });
      const kwhAgreement = candidates.filter(candidate => candidate.kwh === best.kwh).length;
      const amountAgreement = candidates.filter(candidate => candidate.amount === best.amount).length;
      const units = billUnitsOrMeterDifference(best.kwh, best.currentReading, best.previousReading);
      unitsFromMeterReadings = best.kwh === null && units !== null;
      Object.entries(billDetailFields).forEach(([key, input]) => {
        const value = best[key] ?? "";
        input.value = value;
        state.billDetails[key] = String(value);
      });
      billBreakdown.open = true;
      ocrText.textContent = redactSensitiveOcrText(best.text) || "No text was recognized.";
      ocrDetails.hidden = false;

      if (units !== null) {
        state.kwh = units;
        inputKwh.value = units;
      }
      if (best.amount !== null) {
        state.bill = best.amount;
        inputBill.value = best.amount.toFixed(2);
      }
      if (/NEA\s+ELECTRICITY\s+BILL|NEPAL\s+ELECTRICITY\s+AUTHORITY/i.test(best.text)) {
        currencySelect.value = "NPR ";
        currencySelect.dispatchEvent(new Event("change"));
        countrySelect.value = "0.041";
        countrySelect.dispatchEvent(new Event("change"));
      }
      if (units !== null || best.amount !== null) {
        state.rate = units > 0 ? state.bill / units : 0;
        inputRate.value = state.rate.toFixed(3);
        const detected = [
          units !== null ? `${units} kWh${best.kwh === null ? " (calculated from meter readings)" : ""}` : null,
          best.amount !== null ? fmtMoney(best.amount) : null
        ].filter(Boolean).join(" and ");
        const confidence = Math.round(best.confidence);
        const agreement = [
          best.kwh !== null ? `kWh agreed in ${kwhAgreement}/${candidates.length} OCR passes` : null,
          best.amount !== null ? `bill amount agreed in ${amountAgreement}/${candidates.length} OCR passes` : null
        ].filter(Boolean).join("; ");
        scanNotice.textContent = `${confidence < 50 ? "Low" : "OCR"} confidence (${confidence}%). Detected ${detected}. ${agreement}. Please verify the result.`;
      } else {
        scanNotice.textContent = `No bill values were confidently identified (${Math.round(best.confidence)}% OCR confidence). Review the recognized text or enter values manually.`;
      }
      update();
    } catch (error) {
      scanNotice.textContent = `OCR failed: ${error.message}. Please enter values manually.`;
    }
  }

  async function readWithAi(file) {
    try {
      scanNotice.textContent = "Reading bill with AI…";
      const url = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const res = await fetch("/api/read", { method: "POST", body: JSON.stringify({ type: file.type, data: url.split(",")[1] }) });
      const v = await res.json();
      if (!res.ok) throw new Error(v.error);
      ["period", "previousReading", "currentReading", "meterMultiplier"].forEach(key => {
        state.billDetails[key] = billDetailFields[key].value = String(v[key] ?? "");
      });
      currencySelect.value = "NPR ";
      currencySelect.dispatchEvent(new Event("change"));
      countrySelect.value = "0.041";
      state.co2Factor = 0.041;
      state.countryLabel = "Nepal — Hydro-dominant";
      state.kwh = v.kwh ?? 0;
      state.bill = v.amount ?? 0;
      state.rate = state.kwh > 0 ? state.bill / state.kwh : 0;
      inputKwh.value = v.kwh ?? "";
      inputBill.value = v.amount ?? "";
      inputRate.value = state.rate.toFixed(3);
      scanNotice.textContent = "Bill read by AI and saved in the bills folder. Please check every value.";
      update();
      return true;
    } catch (error) {
      console.warn("AI reader unavailable:", error.message);
      return false;
    }
  }

  function redactSensitiveOcrText(text) {
    return text.replace(
      /^([^\n]*?(?:consumer[ \t]*(?:id|no)|pan[ \t]*(?:number|no)?|phone[ \t]*(?:number|no)?|meter[ \t]*(?:no|number)|account[ \t]*(?:no|number))[ \t]*[:#]?).*$/gim,
      "$1 [redacted]"
    );
  }

  update();
}

function initAppliancePage() {
  stepHeader(2);
  renderAppliances();

  const tally = document.getElementById("footerStandbyText");
  const standby = totalStandby();
  tally.textContent = `${standby.toFixed(1)} kWh estimated / mo`;
  const warning = document.getElementById("standbyWarning");
  if (warning) {
    warning.textContent = state.kwh > 0 && standby > state.kwh
      ? `Warning: estimated standby use (${standby.toFixed(1)} kWh) exceeds billed units (${state.kwh.toFixed(1)} kWh).`
      : `Estimated standby use: ${standby.toFixed(1)} kWh over 30 days.`;
    warning.classList.toggle("warning", state.kwh > 0 && standby > state.kwh);
  }

  document.getElementById("resetAppliancesBtn")?.addEventListener("click", () => {
    APPLIANCES.forEach(a => {
      state.qty[a.id] = a.defQty;
      state.unplugged[a.id] = false;
    });
    saveState();
    renderAppliances();
  });
}

function renderAppliances() {
  const grid = document.getElementById("applianceGrid");
  if (!grid) return;
  grid.innerHTML = "";

  APPLIANCES.forEach(a => {
    const quantity = state.qty[a.id];
    const kwh = standbyKwh(a.watts * quantity, a.hours, 30);
    const card = document.createElement("div");
    card.className = `app-card ${quantity > 0 ? "selected" : ""}`;
    card.innerHTML = `
      <div>
        <div class="app-card-top">
          <span class="app-emoji">${a.emoji}</span>
          <span class="app-pill">${kwh.toFixed(1)} kWh</span>
        </div>
        <div class="app-name">${a.name}</div>
        <div class="app-meta">${a.watts}W · ${a.hours}h/day idle</div>
      </div>
      <div class="qty-bar">
        <button class="qty-btn" type="button" data-id="${a.id}" data-d="-1" aria-label="Decrease ${a.name}">−</button>
        <span class="qty-val">${quantity}</span>
        <button class="qty-btn" type="button" data-id="${a.id}" data-d="1" aria-label="Increase ${a.name}">+</button>
      </div>`;
    grid.appendChild(card);
  });

  grid.querySelectorAll(".qty-btn").forEach(button => {
    button.addEventListener("click", () => {
      const id = button.dataset.id;
      state.qty[id] = Math.max(0, state.qty[id] + Number(button.dataset.d));
      if (state.qty[id] === 0) state.unplugged[id] = false;
      saveState();
      renderAppliances();
      const tally = document.getElementById("footerStandbyText");
      if (tally) tally.textContent = `${totalStandby().toFixed(1)} kWh estimated / mo`;
      const warning = document.getElementById("standbyWarning");
      if (warning) {
        const standby = totalStandby();
        warning.textContent = state.kwh > 0 && standby > state.kwh
          ? `Warning: estimated standby use (${standby.toFixed(1)} kWh) exceeds billed units (${state.kwh.toFixed(1)} kWh).`
          : `Estimated standby use: ${standby.toFixed(1)} kWh over 30 days.`;
        warning.classList.toggle("warning", state.kwh > 0 && standby > state.kwh);
      }
    });
  });
}

function initImpactPage() {
  stepHeader(3);
  renderDashboard();

  document.getElementById("scaleToggle").addEventListener("change", event => {
    document.getElementById("scaleDetails").classList.toggle("open", event.target.checked);
  });

  document.getElementById("resetBtn").addEventListener("click", () => {
    Object.assign(state, structuredClone(defaultState));
    saveState();
    window.location.href = "bill-details.html";
  });
}

function renderDashboard() {
  const phantom = totalStandby();
  const saved = savedStandby();
  const remaining = Math.max(0, phantom - saved);
  const totalBill = Math.max(state.kwh, phantom, 1);
  const active = Math.max(0, totalBill - phantom);
  const annualCo2 = phantom * 12 * state.co2Factor;
  const savedCo2 = saved * 12 * state.co2Factor;

  document.getElementById("activeGridBadge").textContent = `Grid: ${state.countryLabel} · ${state.co2Factor} kg CO₂/kWh`;
  document.getElementById("kpiCo2").textContent = annualCo2 < 10 ? `${annualCo2.toFixed(1)} kg` : `${Math.round(annualCo2)} kg`;
  document.getElementById("kpiCo2Sub").textContent = `${state.co2Factor} kg CO₂ / kWh factor`;
  document.getElementById("kpiKwh").textContent = `${phantom.toFixed(1)} kWh`;
  document.getElementById("kpiPct").textContent = `${((phantom / totalBill) * 100).toFixed(1)}% of ${state.kwh.toFixed(0)} kWh bill`;

  document.getElementById("breakdownTotal").textContent = `${totalBill.toFixed(0)} kWh total`;
  document.getElementById("barActive").style.width = `${(active / totalBill) * 100}%`;
  document.getElementById("barPhantom").style.width = `${(remaining / totalBill) * 100}%`;
  document.getElementById("barSaved").style.width = `${(saved / totalBill) * 100}%`;
  document.getElementById("legActive").textContent = `Active (${active.toFixed(1)} kWh)`;
  document.getElementById("legPhantom").textContent = `Standby (${remaining.toFixed(1)} kWh)`;
  document.getElementById("legSaved").textContent = `Saved (${saved.toFixed(1)} kWh)`;

  const simGrid = document.getElementById("simGrid");
  simGrid.innerHTML = "";
  const activeDevices = APPLIANCES.filter(a => state.qty[a.id] > 0);
  if (!activeDevices.length) {
    simGrid.innerHTML = `<div style="color:var(--text-secondary); font-size:0.88rem; padding:12px;">No appliances selected. Return to Idle Appliances to add devices.</div>`;
  } else {
    activeDevices.forEach(a => {
      const quantity = state.qty[a.id];
      const kwh = deviceKwh(a, quantity);
      const unplugged = state.unplugged[a.id];
      const row = document.createElement("div");
      row.className = `sim-row ${unplugged ? "unplugged" : ""}`;
      row.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:1.3rem;">${a.emoji}</span>
          <div>
            <div style="font-family:var(--font-display); font-size:0.88rem; font-weight:600;">${quantity}× ${a.name}</div>
            <div class="mono" style="font-size:0.72rem; color:${unplugged ? "var(--volt)" : "var(--text-muted)"};">
              ${unplugged ? "Saving" : "Waste"}: ${kwh.toFixed(1)} kWh/mo · ${(kwh * state.co2Factor).toFixed(2)} kg CO₂
            </div>
          </div>
        </div>
        <label class="switch">
          <input type="checkbox" ${unplugged ? "checked" : ""} data-sim="${a.id}" aria-label="Unplug ${a.name}" />
          <span class="slider"></span>
        </label>`;
      simGrid.appendChild(row);
    });

    simGrid.querySelectorAll("input[data-sim]").forEach(input => {
      input.addEventListener("change", () => {
        state.unplugged[input.dataset.sim] = input.checked;
        saveState();
        renderDashboard();
      });
    });
  }

  const basis = phantom * 0.5;
  const mwhYear = (basis * 12 * 10000) / 1000;
  const tonsYear = (basis * 12 * state.co2Factor * 10000) / 1000;
  document.getElementById("scaleMwh").textContent = Math.round(mwhYear).toLocaleString();
  document.getElementById("scaleTons").textContent = tonsYear < 10 ? tonsYear.toFixed(1) : Math.round(tonsYear).toLocaleString();
  document.getElementById("scaleCars").textContent = Math.round(tonsYear / TONS_CO2_PER_CAR).toLocaleString();
}
