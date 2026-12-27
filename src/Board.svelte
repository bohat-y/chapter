<script>
  // All of the gathering's notes on one board: a plain list on a phone, columns when there
  // is room. Any card can be dragged into any column; hold first on a touch screen.
  import { circle } from './circle.svelte.js';
  import { noteDrag } from './note-drag.js';
  import Note from './Note.svelte';
  let { notes, marks = {}, movable = true, onopen, onquestion, onedit } = $props();

  let control;
  // The page itself scrolls, so stand in for the scrolling element the dragger expects.
  const page = {
    getBoundingClientRect: () => ({ left: 0, top: 56, right: innerWidth, bottom: innerHeight }),
    scrollBy: (options) => window.scrollBy(options),
  };
  function board(node) {
    control = noteDrag(node, {
      scroller: () => page,
      canMove: () => movable,
      canInteract: () => true,
      notesById: () => new Map(notes.map((n) => [n.id, n])),
      onDrop: (noteId, beforeId, placement) => circle.here({ type: 'move-note', noteId, beforeId, ...placement }),
      onMenu: (id) => onopen(notes.find((n) => n.id === id)),
      onError: (message) => circle.say(message || 'That spot just changed. Try again.'),
    });
    const observer = new ResizeObserver(() => control?.relayout());
    observer.observe(node.parentElement);
    return {
      destroy() {
        observer.disconnect();
        control.destroy();
        control = null;
      },
    };
  }
  const relayout = () => control?.relayout();
  $effect(() => {
    void notes;
    void marks;
    requestAnimationFrame(relayout);
  });
</script>

<div class="board" use:board>
  {#each [0, 1, 2] as slot}<div class="drop-slot" data-slot={slot} hidden aria-hidden="true">Drop here</div>{/each}
  {#each notes as note (note.id)}
    <Note
      {note}
      marks={marks[note.id]}
      about={note.questionId ? circle.questions.find((q) => q.id === note.questionId) : null}
      {onopen}
      {onquestion}
      {onedit}
      onresize={relayout}
    />
  {/each}
</div>
