// src/utils/phone.js - Strict 11-digit Pakistani mobile number validator (03XXXXXXXXX)
function normalizePkPhone(input) {
  let digits = String(input || '').replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith('0092') && digits.length === 14) {
    digits = `0${digits.slice(4)}`;
  }
  return digits;
}

function isValidPkPhone(input) {
  return /^03\d{9}$/.test(normalizePkPhone(input));
}

module.exports = { normalizePkPhone, isValidPkPhone };
