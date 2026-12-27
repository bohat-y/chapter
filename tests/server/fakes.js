// What Cloudflare has and this computer does not.
import { WorkerEntrypoint } from 'cloudflare:workers';

// A rate limit that turns one address away, and nobody else.
export class Limit extends WorkerEntrypoint {
  limit({ key }) {
    return { success: key !== 'somebody-in-a-hurry' };
  }
}

// The page, as Cloudflare hands it out with public/_headers.
export class Files extends WorkerEntrypoint {
  fetch() {
    return new Response('the page', { headers: { 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
  }
}

// Answers like Workers AI, for free.
export class PretendAI extends WorkerEntrypoint {
  run(model, input) {
    if (!input.messages[0].content.length) return { response: '' };
    const isPhoto = JSON.stringify(input).includes('image_url');
    return { response: isPhoto ? '["What stayed with you?"]' : 'Romans 12:18' };
  }
}

// The first model never answers, and the next one does it in its own words.
export class ClumsyAI extends WorkerEntrypoint {
  run(model, input) {
    if (/llama-3.3|gemma/.test(model)) throw new Error('out of order');
    const isPhoto = JSON.stringify(input).includes('image_url');
    const content = isPhoto
      ? 'My answer\n1. What stayed with you?\n2) "Mary was from Nazareth."\n- What stayed with you?\n***'
      : ' Psalm 133:1 ';
    return { choices: [{ message: { content } }] };
  }
}
