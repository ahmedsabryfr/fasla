/* The pose registry: every pose by name. Poses are plain data (README.md, "Pose"); adding one is adding an entry to one of
   these files (or passing a pose object straight to render()). */
import states from './states.js';
import stretch from './stretch.js';
import grips from './grips.js';
import extras from './extras.js';
import shoulders from './shoulders.js';
import prayer from './prayer.js';

export const POSE_GROUPS = {states, stretch, grips, extras, shoulders, prayer};
export const POSES = {...states, ...stretch, ...grips, ...extras, ...shoulders, ...prayer};
