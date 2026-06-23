const IP   = process.env.EXPO_PUBLIC_API_IP   ?? 'localhost';
const PORT = process.env.EXPO_PUBLIC_API_PORT  ?? '8000';

export const API_BASE = `http://${IP}:${PORT}`;

export const ENDPOINTS = {
  predict    : `${API_BASE}/predict`,
  reconstruct: `${API_BASE}/reconstruct`,
  classify   : `${API_BASE}/classify`,
};