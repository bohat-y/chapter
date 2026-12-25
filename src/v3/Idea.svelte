<script>
  // A word to the people who make Chapter. It goes to them and not to the group (worker/ideas.js).
  // What you wrote stays on this device until it is really sent.
  import { tick } from 'svelte';
  import { storage } from '../session.js';
  import { icon } from './icons.js';
  let { device, build } = $props();
  const uid = $props.id();
  const DRAFT = 'chapter.idea', MOST = 2000;

  const kept = storage.get(DRAFT) ?? {};
  let kind = $state(kept.kind === 'problem' ? 'problem' : 'idea');
  let body = $state(kept.body ?? '');
  let email = $state(kept.email ?? '');
  let wrong = $state.raw({}); // { body, email, sending }
  let busy = $state(false);
  let sent = $state(false);
  let text = $state(), address = $state(), thanks = $state();

  $effect(() => {
    storage.set(DRAFT, body || email ? { kind, body, email } : null);
  });
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    if (!body.trim()) {
      wrong = { body: 'Write something first.' };
      return text.focus();
    }
    if (!address.checkValidity()) {
      wrong = { email: 'That email address doesn’t look right.' };
      return address.focus();
    }
    busy = true;
    wrong = {};
    try {
      const response = await fetch('/api/ideas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, body, email, device, version: build.version, revision: build.commit }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'It couldn’t be sent just now. Please try again in a moment.');
      body = email = '';
      kind = 'idea';
      sent = true;
      await tick();
      thanks.focus();
    } catch (error) {
      wrong = { sending: error instanceof TypeError ? 'Not sent, there is no connection. Your text is still here, so try again in a moment.' : `${error.message} Your text is still here.` };
    } finally {
      busy = false;
    }
  }
  async function again() {
    sent = false;
    await tick();
    text.focus();
  }
</script>

{#if sent}
  <div class="idea-sent">
    <span>{@html icon('check')}</span>
    <h3 tabindex="-1" bind:this={thanks}>Thank you, it’s sent</h3>
    <button type="button" class="btn" onclick={again}>Send another one</button>
  </div>
{:else}
  <form class="idea" novalidate onsubmit={send}>
    <p class="sees">This goes to the people who make Chapter, not to your group.</p>
    <fieldset class="label"><legend class="sr">What is it?</legend>
      <div class="seg">{#each [['idea', 'An idea'], ['problem', 'A problem']] as [value, says]}<label><input type="radio" name="kind" {value} bind:group={kind} />{says}</label>{/each}</div>
    </fieldset>
    <div class="label">
      <label for="{uid}-body">{kind === 'idea' ? 'What would make Chapter better?' : 'What went wrong, and when?'}</label>
      <textarea class="input" id="{uid}-body" rows="5" maxlength={MOST} required bind:this={text} bind:value={body} aria-invalid={!!wrong.body} aria-describedby="{uid}-body-about" oninput={() => (wrong = {})}></textarea>
      <span id="{uid}-body-about">{#if wrong.body}<span class="problem" role="alert">{wrong.body}</span>{:else if body.length > MOST - 200}<small>{MOST - body.length} characters left</small>{/if}</span>
    </div>
    <div class="label">
      <label for="{uid}-email">Your email <small>only if you want an answer</small></label>
      <input class="input" id="{uid}-email" type="email" maxlength="120" autocomplete="email" enterkeyhint="send" bind:this={address} bind:value={email} aria-invalid={!!wrong.email} aria-describedby="{uid}-email-about" oninput={() => (wrong = {})} />
      <span id="{uid}-email-about">{#if wrong.email}<span class="problem" role="alert">{wrong.email}</span>{/if}</span>
    </div>
    {#if wrong.sending}<p class="problem" role="alert">{wrong.sending}</p>{/if}
    <button type="submit" class="btn primary block" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
    <p class="sees">We get what you write here, the app version and that you use a {device}. Not your name, your group or your notes.</p>
  </form>
{/if}
