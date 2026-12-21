export const VEHICLE_TYPES = ['2W', '3W', '4W', 'Commercial'];

export const VEHICLE_PRESETS = {
  '2W': {
    Honda: {
      'Activa 6G': ['STD', 'DLX', 'H-Smart'],
      'Shine 125': ['Drum', 'Disc'],
      'SP 125': ['Drum', 'Disc', 'Sports'],
      Unicorn: ['STD'],
    },
    TVS: {
      Jupiter: ['110 SMW', 'ZX', 'Classic', '125 Disc'],
      iQube: ['Electric S', 'ST 3.4 kWh', 'STD'],
      'Apache RTR 160': ['2V Drum', '4V Disc', 'Dual Channel ABS'],
      'NTorq 125': ['Race Edition', 'XT', 'Super Squad'],
    },
    Hero: {
      'Splendor Plus': ['Drum', 'XTEC', 'XTEC 2.0'],
      'HF Deluxe': ['Kick', 'Self i3S'],
      'Glamour 125': ['Drum', 'Disc', 'XTEC'],
    },
    Bajaj: {
      'Pulsar 150': ['Single Disc', 'Twin Disc'],
      'Platina 110': ['Drum', 'ABS'],
      Chetak: ['2901', '3201 TecPac'],
    },
    Yamaha: {
      'FZ-S FI V4': ['STD', 'DLX'],
      'RayZR 125': ['Drum', 'Disc Hybrid'],
    },
    'Royal Enfield': {
      'Classic 350': ['Redditch', 'Halcyon', 'Signals', 'Dark'],
      'Hunter 350': ['Retro', 'Dapper', 'Rebel'],
    },
  },
  '3W': {
    Bajaj: {
      'RE Compact': ['CNG Auto', 'LPG Auto', 'Petrol Auto'],
      'Maxima Z': ['CNG Passenger', 'LPG'],
      'Maxima C': ['CNG Cargo', 'Diesel Cargo'],
    },
    Piaggio: {
      'Ape City Plus': ['CNG', 'LPG', 'Diesel'],
      'Ape Xtra LDX': ['Diesel Cargo', 'CNG Cargo'],
      'Ape E-City': ['FX Max EV'],
    },
    Mahindra: {
      Treo: ['SFT EV', 'HRT EV', 'Zor Cargo'],
      Alfa: ['DX Passenger', 'Plus Cargo'],
    },
    TVS: {
      'King Deluxe': ['CNG', 'LPG', 'Petrol'],
      'King Kargo': ['CNG', 'Diesel'],
    },
  },
  '4W': {
    'Maruti Suzuki': {
      Swift: ['LXI', 'VXI', 'ZXI', 'ZXI AMT'],
      Dzire: ['LXI', 'VXI', 'ZXI', 'Tour S CNG'],
      Baleno: ['Sigma', 'Delta', 'Zeta', 'Alpha'],
      Ertiga: ['LXI', 'VXI CNG', 'ZXI'],
    },
    Hyundai: {
      i20: ['Era', 'Magna', 'Sportz', 'Asta'],
      Creta: ['E', 'EX', 'S', 'SX'],
      'Grand i10 Nios': ['Era', 'Magna', 'Sportz CNG'],
    },
    Tata: {
      Nexon: ['Smart', 'Pure', 'Creative', 'Fearless'],
      Punch: ['Pure', 'Adventure', 'Accomplished'],
      Tiago: ['XE', 'XM', 'XT', 'XZ+'],
    },
    Mahindra: {
      Bolero: ['B4', 'B6', 'B6 Opt'],
      XUV700: ['MX', 'AX5', 'AX7'],
      Scorpio: ['S11', 'N Z4', 'N Z8'],
    },
    Toyota: {
      'Innova Crysta': ['GX', 'VX', 'ZX'],
      Glanza: ['E', 'S', 'G', 'V'],
    },
  },
  Commercial: {
    Tata: {
      'Ace Gold': ['Petrol CX', 'Diesel Plus', 'CNG Plus', 'EV'],
      Intra: ['V10', 'V30', 'V50 Gold'],
      '407 Gold': ['SFC', 'LPT'],
    },
    'Ashok Leyland': {
      Dost: ['Strong LS', 'Lite', 'Plus LE'],
      'Bada Dost': ['i2', 'i3+', 'i4'],
      Ecomet: ['1015 HE', '1215 HE'],
    },
    Mahindra: {
      'Bolero Pik-Up': ['FB 1.3T', 'FB 1.7T', 'Maxx City'],
      Jeeto: ['Plus Diesel', 'Plus CNG', 'Strong'],
    },
    Eicher: {
      'Pro 2049': ['CBC', 'FSD'],
      'Pro 2059XP': ['12ft', '14ft', '17ft'],
    },
  },
};

export function getPresetBrands(vehicleType, customCatalog = []) {
  const preset = Object.keys(VEHICLE_PRESETS[vehicleType] || {});
  const extra = customCatalog
    .filter((v) => v.type === vehicleType && v.brand)
    .map((v) => v.brand);
  return [...new Set([...preset, ...extra])].sort();
}

export function getPresetModels(vehicleType, brand, customCatalog = []) {
  const preset = Object.keys(VEHICLE_PRESETS[vehicleType]?.[brand] || {});
  const extra = customCatalog
    .filter((v) => v.type === vehicleType && v.brand === brand && v.model)
    .map((v) => v.model);
  return [...new Set([...preset, ...extra])].sort();
}

export function getPresetVariants(vehicleType, brand, model, customCatalog = []) {
  const preset = VEHICLE_PRESETS[vehicleType]?.[brand]?.[model] || [];
  const extra = customCatalog
    .filter((v) => v.type === vehicleType && v.brand === brand && v.model === model && v.variant)
    .map((v) => v.variant);
  return [...new Set([...preset, ...extra])];
}
