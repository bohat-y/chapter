<script>
  // One low-poly person, acting out the same moods as the ink drawings.
  import { onMount, untrack } from 'svelte';
  import { taste } from '../taste.svelte.js';
  import { actor } from './actors.js';
  let { persona, size, round = false, shade = false, scene = '', delay = 0, enter = false } = $props();
  let canvas = $state(),
    who;

  onMount(() => {
    who = actor(canvas, { key: persona, size, round, shade: shade ? SHADE : '' }, enter ? { rise: -62 } : {});
    const fig = canvas.parentElement;
    if (enter) {
      who.act({ rise: -62 });
      who.play([delay, { rise: 0 }]);
      if (taste.quiet || !taste.speed) who.settle();
    }
    const glance = ({ detail }) =>
      detail === 'blink'
        ? who.play([0, { blink: 1 }], [110, { blink: 0 }])
        : who.play(
            [0, { yaw: detail === 'left' ? -0.42 : 0.42, glance: detail === 'left' ? -0.8 : 0.8 }],
            [1100, { yaw: 0, glance: 0 }],
          );
    fig.addEventListener('glance', glance);
    return () => who.leave();
  });
  const SHADE = '#f2b51d'; // --yours
  $effect(() => who?.redraw(size, round, shade ? SHADE : ''));

  // Which way someone sits who is talking just now: -1 left, 1 right.
  function speaker() {
    const one = canvas.closest('ul, .council')?.querySelector('.fig.post, .fig.hop');
    return one ? Math.sign(one.getBoundingClientRect().x - canvas.getBoundingClientRect().x) : 0;
  }
  let was = '';
  $effect(() => {
    const now = scene;
    if (!who || now === was) return;
    was = now;
    untrack(() => {
      if (now === 'hop') who.play([delay, { rise: 11, nod: -0.06 }], [delay + 210, { rise: 0, nod: 0 }]);
      else if (now === 'post')
        who.play(
          [0, { rise: 9, nod: -0.06 }],
          [210, { rise: 3, nod: 0.05 }],
          [520, { nod: -0.04 }],
          [900, { nod: 0.05 }],
          [1300, { rise: 0, nod: 0 }],
        );
      else if (now === 'love' || now === 'nod')
        who.play([0, { nod: 0.24 }], [230, { nod: 0.02 }], [430, { nod: 0.17 }], [640, { nod: 0 }]);
      else if (now === 'heard') {
        const side = speaker();
        who.play([delay * 0.2 + 80, { yaw: side * 0.46, tilt: side ? side * -0.04 : 0.07 }]);
      } else if (now === 'think') think();
      else if (now === 'write') write();
      else who.settle();
    });
  });
  // Thinking and writing go on for as long as they last.
  let again;
  const later = (fn, ms) => (again = setTimeout(fn, ms / (taste.speed || 1)));
  function think(n = 0) {
    clearTimeout(again);
    if (scene !== 'think' || !taste.speed || taste.quiet) return;
    who.act(n % 2 ? { yaw: 0.16, tilt: -0.05, nod: -0.05 } : { yaw: -0.18, tilt: 0.07, nod: -0.09 });
    later(() => think(n + 1), 2500);
  }
  function write(n = 0) {
    clearTimeout(again);
    if (scene !== 'write' || !taste.speed || taste.quiet) return;
    who.act({ nod: 0.2, yaw: n % 2 ? -0.05 : 0.07, lean: n % 2 ? 0.012 : -0.012 });
    later(() => write(n + 1), 1300);
  }
  $effect(() => () => clearTimeout(again));
</script>

<canvas class="carved" bind:this={canvas}></canvas>
