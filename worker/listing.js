// What search engines may list: the front page of the live site, and nothing else. A group's address is all it
// takes to read its notes, so everything says "don't list me" unless it is on this list. public/_headers says it
// for the files that Cloudflare hands out without asking the Worker.
import { SITES } from '../shared/sites.js';

const FRONT_PAGE = `${SITES.live}/`;

export function markForSearch({ url }, response) {
  if (response.webSocket) return response; // a connection is not a page, and can't be wrapped
  const marked = new Response(response.body, response);
  if (url === FRONT_PAGE) marked.headers.delete('X-Robots-Tag');
  else marked.headers.set('X-Robots-Tag', 'noindex');
  return marked;
}
