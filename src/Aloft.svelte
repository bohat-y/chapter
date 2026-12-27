<script>
  // What drifts over the wall behind everything: small books and crosses, very slowly. They
  // move in lanes, every other lane a little slower, so none ever crosses another.
  import { taste } from './taste.svelte.js';
  let { wide = false } = $props();
  const id = $props.id();
  // One tile of the pattern: four lanes of three. A large screen has more wall, so they stand further apart.
  const W = $derived(wide ? 440 : 328),
    H = $derived(wide ? 372 : 306);
  const book = 'M-7 7.2V-7a2.6 2.6 0 0 1 2.600-2.600H7V9.800H-4.400a2.600 2.600 0 0 1 0-5.200H7';
  const bible = `${book}M1.300-7v7.600M-1.300-4.500h5.200`;
  const open =
    'M0-5.200C-2.600-7-6-7.500-10-7.500V5.800c4 0 7.400.6 10 2.400 2.600-1.800 6-2.400 10-2.400V-7.500c-4 0-7.400.5-10 2.300zM0-5.200V8.200';
  const cross = 'M-2.100-10.500h4.200v5h4.900v4.200H2.100v11.800h-4.200V-1.300h-4.900v-4.200h4.900z';
  // [what, lane, row, how far it leans]
  const layers = [
    [
      [cross, 0, 0.1, -8],
      [open, 0, 1.15, 7],
      [book, 0, 2.05, -14],
      [bible, 2, 0.6, 12],
      [cross, 2, 1.55, 6],
      [open, 2, 2.6, -9],
    ],
    [
      [book, 1, 0.45, 15],
      [cross, 1, 1.5, 9],
      [bible, 1, 2.45, -10],
      [open, 3, 0.05, 10],
      [bible, 3, 1.05, -13],
      [cross, 3, 2.1, -6],
    ],
  ];
</script>

<div class="aloft" class:drifting={taste.drift} aria-hidden="true">
  {#each layers as layer, i}
    <svg style="--tile: {H}px; --time: {H / (i ? 2 : 2.9)}s">
      <pattern id="{id}-{i}" width={W} height={H} patternUnits="userSpaceOnUse">
        <!-- Twice, so that one on the edge of the tile is whole. -->
        {#each [0, H] as below}{#each layer as [d, lane, row, lean]}<path
              {d}
              transform="translate({(lane + 0.5) * (W / 4)} {row * (H / 3) + below}) rotate({lean})"
            />{/each}{/each}
      </pattern>
      <rect width="100%" height="100%" fill="url(#{id}-{i})" />
    </svg>
  {/each}
</div>
