import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The compiled Worker, in workerd, with storage that is thrown away afterwards.
const disk = mkdtempSync(join(tmpdir(), 'chapter-test-'));
const child = spawnSync('workerd', ['test', '--directory-path=disk=' + disk, 'tests/room.capnp'], { stdio: 'inherit' });
rmSync(disk, { recursive: true, force: true });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
