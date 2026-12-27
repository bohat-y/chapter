import { WorkerEntrypoint } from 'cloudflare:workers';
// Exercise both responses of the platform binding deterministically in workerd.
// Answers like Workers AI, for free.
export class PretendAI extends WorkerEntrypoint {
  run(model, input) {
    return {
      response: input.messages[0].content.length
        ? JSON.stringify(input).includes('image_url')
          ? '["What stayed with you?"]'
          : 'Romans 12:18'
        : '',
    };
  }
}
export class CreationLimit extends WorkerEntrypoint {
  limit({ key }) {
    return { success: key !== 'limited-test-client' };
  }
}
