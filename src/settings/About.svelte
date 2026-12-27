<script>
  // Settings → About Chapter: what it is, how to support it, the legal pages and which version this is.
  import { fmt } from '../calendar.js';
  import { LINKS } from '../links.js';
  import Outside from './Outside.svelte';
  let { build } = $props();
</script>

<div class="plate-scene">
  <svg class="logo" viewBox="0 0 40 40" aria-hidden="true">
    <rect width="40" height="40" rx="12" fill="#293d35" /><path
      d="M12 30V17a8 8 0 0 1 16 0v13M17 30V18a3 3 0 0 1 6 0v12"
      fill="none"
      stroke="#f3d79f"
      stroke-width="2"
    />
  </svg>
</div>
<div class="folio-body hub">
  <p>
    One shared page for people who meet and talk. Everyone writes on their own phone, and the notes are still there next
    time.
  </p>

  <h3 class="part">Support Chapter</h3>
  <ul class="ways">
    <li><Outside sign="heart" title="Become a sponsor" href={LINKS.sponsor} /></li>
    <li><Outside sign="code" title="Contribute on GitHub" href={LINKS.code} /></li>
  </ul>

  <h3 class="part">Legal</h3>
  <ul class="ways">
    <li><Outside sign="lock" title="Privacy policy" href={LINKS.privacy} /></li>
    <li><Outside sign="paper" title="Terms of use" href={LINKS.terms} /></li>
  </ul>

  <p class="version">
    Version {build.version}<br />{[
      build.on && fmt(build.on, { day: 'numeric', month: 'long', year: 'numeric' }),
      build.from,
    ]
      .filter(Boolean)
      .join(', ')}
  </p>
</div>
