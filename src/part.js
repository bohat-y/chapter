// Parts of the app that are fetched when somebody opens them. After an update, the ones an open page
// has not fetched yet are gone from the server. Then the page opens itself again, once, and has the
// new version in the same place. Without a connection it stays as it is: a page that is open still works.
const KEY = 'chapter.renewed',
  ONCE_IN = 20_000;
const lately = () => {
  try {
    return Date.now() - Number(sessionStorage.getItem(KEY)) < ONCE_IN;
  } catch {
    return true;
  }
};

export async function part(load) {
  try {
    return await load();
  } catch {
    const there =
      !lately() &&
      (await fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout?.(5000) }).then(
        (r) => r.ok,
        () => false,
      ));
    if (!there) throw new Error('It couldn’t be loaded just now. Please try again in a moment.');
    sessionStorage.setItem(KEY, Date.now());
    location.reload();
    return new Promise(() => {}); // nothing more to show here
  }
}
