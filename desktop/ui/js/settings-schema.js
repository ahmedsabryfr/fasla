// The settings of this platform, from the one definition in core/settings.js.
import {BY_KEY, engineConfig as fromSettings, normalize as norm, rowsFor, settingsFor} from '../core/settings.js';
import {os} from './bridge.js';

export const platform = os; // 'windows' or 'mac'
export const SCHEMA = Object.fromEntries(settingsFor(platform).map(s => [s.key, s]));
// who: 'noodle' or 'sister' (core/who.js), whose name and pronouns the words use
export const rows = who => rowsFor(platform, who);

// Anything in, a full and valid settings object out. Unknown keys are dropped.
export const normalize = raw => norm(raw, platform);

export const engineConfig = settings => fromSettings(key => settings[key] ?? BY_KEY[key].def);
