import { api } from '../server/analyze.js';

export const maxDuration = 180;
export default {
  fetch(request) {
    return api(request, process.env);
  }
};
