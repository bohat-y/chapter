// What someone just did, worked out from the notebook before and after.
const DID = {
  thought: 'added a note',
  question: 'asked a question',
  prayer: 'added a prayer',
  sketch: 'added a sketch',
  image: 'added a photo',
};
const FELT = { heart: 'loved', light: 'found insight in', question: 'is unsure about' };

// `mood` is how their figure moves; `did` is there only when it is worth telling you.
export function whatsNew(before, after, actor, me, nameOf = () => '') {
  for (const topic of before ? after.topics : []) {
    const old = before.topics.find((t) => t.id === topic.id);
    if (!old) return { topicId: topic.id, mood: 'nod', did: `${topic.source ? 'imported' : 'planned'} ${topic.title}` };
    const said = (t, answer) => t.attending?.[answer].includes(actor);
    // `local`: only worth a word to those who have this gathering open.
    if (said(topic, 'yes') && !said(old, 'yes'))
      return { topicId: topic.id, local: true, mood: 'hop', did: 'is coming' };
    if (said(topic, 'no') && !said(old, 'no'))
      return { topicId: topic.id, local: true, mood: '', did: 'can’t make it' };
  }
  const was = new Map((before?.topics ?? []).flatMap((t) => t.notes.map((n) => [n.id, n])));
  for (const topic of after?.topics ?? [])
    for (const note of topic.notes) {
      const old = was.get(note.id);
      const at = { topicId: topic.id, noteId: note.id };
      if (!old) {
        if (note.authorId === actor && !note.deleted)
          return { ...at, mood: 'post', did: DID[note.kind] ?? DID.thought };
        continue;
      }
      if ((note.replies ?? []).some((r) => r.authorId === actor && !(old.replies ?? []).some((o) => o.id === r.id))) {
        const own = note.authorId === actor;
        return {
          ...at,
          mood: 'post',
          did:
            note.authorId === me
              ? 'replied to you'
              : own
                ? 'added to their note'
                : `replied to ${nameOf(note.authorId)}`,
        };
      }
      for (const kind of Object.keys(FELT)) {
        const has = (n) => n.reactions?.[kind]?.includes(actor);
        // Everyone sees the figure react, but only the author is told in words.
        if (has(note) && !has(old))
          return {
            ...at,
            mood: kind === 'heart' ? 'love' : 'nod',
            did: note.authorId === me ? `${FELT[kind]} your ${note.kind === 'question' ? 'question' : 'note'}` : '',
          };
      }
    }
  return null;
}
