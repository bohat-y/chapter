// Where workerd begins: every file adds its tests, and all of them run, one after the other.
import { runAll } from './harness.js';
import './groups.js';
import './photos.js';
import './limits.js';
import './world.js';
import './handover.js';
import './listing.js';

export default { test: (controller, env) => runAll(env) };
