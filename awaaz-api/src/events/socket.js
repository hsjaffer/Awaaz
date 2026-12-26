// src/events/socket.js - Socket.IO with JWT handshake auth & tenant/customer-scoped rooms (Lab 4 & Task 3/4)
const { Server } = require('socket.io');
const config = require('../config/env');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');
const { logger } = require('../utils/logger');

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: config.corsAllowedOrigins,
      credentials: true,
    },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
    },
  });

  // Handshake middleware: verify JWT before allowing connection!
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication token required'));
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      socket.data.tenantId = payload.tenantId;

      if (payload.role === 'customer') {
        const user = await User.findById(payload.sub).select('phone');
        socket.data.phone = user?.phone || '';
      }
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.data.role === 'owner' && socket.data.tenantId) {
      socket.join(`tenant:${socket.data.tenantId}`);
      logger.info({ tenantId: socket.data.tenantId }, 'owner socket joined tenant room');
    } else if (socket.data.role === 'customer' && socket.data.phone) {
      socket.join(`customer:${socket.data.phone}`);
      logger.info('customer socket joined personal room');
    }

    socket.on('disconnect', () => {
      // cleaned up automatically by Socket.IO
    });
  });

  return io;
}

function emitToTenant(tenantId, event, data) {
  if (io && tenantId) {
    io.to(`tenant:${tenantId}`).emit(event, data);
  }
}

function emitToCustomer(phone, event, data) {
  if (io && phone) {
    io.to(`customer:${phone}`).emit(event, data);
  }
}

function getIo() {
  return io;
}

module.exports = { initSocket, emitToTenant, emitToCustomer, getIo };
