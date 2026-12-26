'use client';

import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getStoredToken } from './api';

export function useAwaazSocket() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const apiOrigin = process.env.NEXT_PUBLIC_SOCKET_URL || `http://${host}:3000`;
    const s = io(apiOrigin, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', () => setConnected(false));
    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, []);

  return { socket, connected };
}
