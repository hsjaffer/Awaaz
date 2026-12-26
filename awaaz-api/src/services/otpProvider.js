// src/services/otpProvider.js - Pluggable OTP delivery interface (Task 3)
// Swap ConsoleOtpProvider with a real SMS provider (e.g. Twilio/Jazz/Telenor) in production!
const { logger, maskPhone } = require('../utils/logger');

class OtpProvider {
  // eslint-disable-next-line no-unused-vars
  async send(phone, code) {
    throw new Error('send() must be implemented by OTP provider');
  }
}

class ConsoleOtpProvider extends OtpProvider {
  async send(phone, code) {
    // Development only: print OTP clearly to server console (never log full phone in structured logs)
    if (process.env.NODE_ENV !== 'test') {
      console.log(`\n[DEV OTP] Phone: ${maskPhone(phone)} | Code: ${code}\n`);
    }
    logger.info({ phoneMasked: maskPhone(phone), channel: 'console' }, 'OTP dispatched');
    return { delivered: true, channel: 'console' };
  }
}

const otpProvider = new ConsoleOtpProvider();

module.exports = { OtpProvider, ConsoleOtpProvider, otpProvider };
