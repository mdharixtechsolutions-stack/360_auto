import { INDIAN_STATES } from '../../shared/indianValidation.js';
import { getDistrictsForState } from './indiaDistricts.js';

export const STATE_DISTRICTS = {
  'Tamil Nadu': {
    Ariyalur: ['Ariyalur', 'Jayankondam'],
    Chengalpattu: ['Chengalpattu', 'Tambaram', 'Pallavaram'],
    Chennai: ['Chennai', 'Ambattur', 'Avadi', 'Tambaram'],
    Coimbatore: ['Coimbatore', 'Pollachi', 'Mettupalayam'],
    Cuddalore: ['Cuddalore', 'Chidambaram', 'Virudhachalam'],
    Dharmapuri: ['Dharmapuri', 'Hosur', 'Palacode'],
    Dindigul: ['Dindigul', 'Palani', 'Kodaikanal'],
    Erode: ['Erode', 'Gobichettipalayam', 'Bhavani'],
    Kallakurichi: ['Kallakurichi', 'Tirukoilur'],
    Kancheepuram: ['Kancheepuram', 'Sriperumbudur'],
    Kanniyakumari: ['Nagercoil', 'Marthandam', 'Kanyakumari'],
    Karur: ['Karur', 'Kulithalai'],
    Krishnagiri: ['Krishnagiri', 'Hosur', 'Denkanikottai'],
    Madurai: ['Madurai', 'Melur', 'Usilampatti'],
    Mayiladuthurai: ['Mayiladuthurai', 'Sirkazhi'],
    Nagapattinam: ['Nagapattinam', 'Vedaranyam'],
    Namakkal: ['Namakkal', 'Tiruchengode', 'Rasipuram'],
    Nilgiris: ['Udhagamandalam', 'Coonoor', 'Gudalur'],
    Perambalur: ['Perambalur', 'Kunnam'],
    Pudukkottai: ['Pudukkottai', 'Aranthangi'],
    Ramanathapuram: ['Ramanathapuram', 'Paramakudi', 'Rameswaram'],
    Ranipet: ['Ranipet', 'Arcot', 'Walajah'],
    Salem: ['Salem', 'Attur', 'Mettur'],
    Sivaganga: ['Sivaganga', 'Karaikudi', 'Devakottai'],
    Tenkasi: ['Tenkasi', 'Sankarankovil', 'Courtallam'],
    Thanjavur: ['Thanjavur', 'Kumbakonam', 'Pattukkottai'],
    Theni: ['Theni', 'Bodinayakanur', 'Periyakulam'],
    Thoothukudi: ['Thoothukudi', 'Kovilpatti', 'Tiruchendur'],
    Tiruchirappalli: ['Tiruchirappalli', 'Srirangam', 'Manapparai'],
    Tirunelveli: ['Tirunelveli', 'Ambasamudram', 'Palayamkottai'],
    Tirupathur: ['Tirupathur', 'Vaniyambadi', 'Ambur'],
    Tiruppur: ['Tiruppur', 'Dharapuram', 'Udumalaipettai'],
    Tiruvallur: ['Tiruvallur', 'Tiruttani', 'Ponneri'],
    Tiruvannamalai: ['Tiruvannamalai', 'Arani', 'Polur'],
    Tiruvarur: ['Tiruvarur', 'Mannargudi', 'Thiruthuraipoondi'],
    Vellore: ['Vellore', 'Katpadi', 'Gudiyatham'],
    Viluppuram: ['Viluppuram', 'Tindivanam', 'Gingee'],
    Virudhunagar: ['Virudhunagar', 'Sivakasi', 'Rajapalayam'],
  },
};

export function getLocationSuggestions(locations = [], field, { state = '', district = '' } = {}) {
  const values = [];
  if (field === 'state') values.push(...INDIAN_STATES.map((state) => state.name), ...locations.map((item) => item.state));
  if (field === 'district') {
    values.push(...getDistrictsForState(state), ...Object.keys(STATE_DISTRICTS[state] || {}));
    values.push(...locations.filter((item) => !state || item.state === state).map((item) => item.district));
  }
  if (field === 'city') {
    values.push(...(STATE_DISTRICTS[state]?.[district] || []));
    values.push(...locations.filter((item) => (!state || item.state === state) && (!district || item.district === district)).map((item) => item.city));
  }
  if (field === 'place') values.push(...locations.map((item) => item.place));
  if (field === 'area') values.push(...locations.map((item) => item.area));
  return [...new Set(values.filter(Boolean).map(String))].sort((a, b) => a.localeCompare(b));
}
