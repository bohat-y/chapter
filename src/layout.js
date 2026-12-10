// Preserve a chosen column independently of the sequence within it. Before the
// first spatial move, unplaced notes use the existing balanced layout.
export function layoutCards(box, cards, placement, notesById) {
  const width = box.clientWidth;
  const count = width >= 900 ? 3 : width >= 540 ? 2 : 1;
  const gap = 10;
  const cardWidth = (width - gap * (count - 1)) / count;
  const heights = Array(count).fill(0);
  box.dataset.columns = count;
  box.classList.toggle('masonry', count > 1 && cards.length > 0);
  for (const [i, card] of cards.entries()) {
    card.style.order = i;
    if (count === 1) {
      card.dataset.column = '0';
      continue;
    }
    card.style.width = cardWidth + 'px';
    const saved = notesById.get(card.dataset.note)?.column;
    const column =
      placement?.get(card) ??
      (Number.isFinite(saved) ? Math.round(saved * (count - 1)) : heights.indexOf(Math.min(...heights)));
    card.dataset.column = column;
    card.style.left = column * (cardWidth + gap) + 'px';
    card.style.top = heights[column] + 'px';
    heights[column] += card.offsetHeight + gap;
  }
  if (count === 1)
    for (const card of cards) {
      card.style.removeProperty('width');
      card.style.removeProperty('left');
      card.style.removeProperty('top');
    }
  for (const slot of box.querySelectorAll('.drop-slot')) {
    const i = Number(slot.dataset.slot);
    slot.hidden = !cards.length || i >= count || heights[i] > 0 || count === 1;
    slot.style.width = cardWidth + 'px';
    slot.style.left = i * (cardWidth + gap) + 'px';
  }
  box.style.height = count > 1 && cards.length ? Math.max(...heights) - gap + 'px' : '';
}
