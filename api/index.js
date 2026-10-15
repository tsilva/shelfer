import { api } from '../server/analyze.js';

export const maxDuration = 180;
export default {
  fetch(request) {
    return api(request, { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY });
  }
};
