import axios from 'axios';
import { Capacitor } from '@capacitor/core';

export const API_URL = Capacitor.isNativePlatform() ? 'https://propard.site' : window.location.origin;

const api = axios.create({
  baseURL: API_URL
});

export default api;
