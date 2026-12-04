import { buildGeometry } from './geometry.js';

try {
  const geometry = buildGeometry();
  postMessage(geometry, Object.values(geometry).map(array => array.buffer));
} catch (error) {
  postMessage({ error: error.message });
}
