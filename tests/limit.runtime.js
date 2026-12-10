import { WorkerEntrypoint } from 'cloudflare:workers';
// Exercise both responses of the platform binding deterministically in workerd.
export class CreationLimit extends WorkerEntrypoint {
  limit({ key }) {
    return { success: key !== 'limited-test-client' };
  }
}
