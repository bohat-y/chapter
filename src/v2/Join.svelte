<script>
  import { figureSvg, avatarSvg, PERSONA_NAMES } from '../figures.js';
  import { PERSONAS } from '../../shared/state.js';
  import { resizeAvatar, resizeAvatarFromUrl } from '../image.js';

  let { flow = 'chair', circleName, members = [], identity, onJoin } = $props();

  const used = (p) => members.filter((m) => m.persona === p).length;
  let name = $state(identity?.name && identity.name !== 'You' ? identity.name : '');
  let persona = $state(
    identity?.persona && PERSONAS.includes(identity.persona)
      ? identity.persona
      : [...PERSONAS].sort((a, b) => used(a) - used(b))[0],
  );
  let busy = $state(false);
  let err = $state('');
  let phase = $state('join'); // arch flow: join -> knock -> open -> zoom
  let fit = $state(1);
  let image = $state('');
  let imgLink = $state('');
  let imgErr = $state('');
  let imgBusy = $state(false);
  let showPhoto = $state(false);

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    imgErr = ''; imgBusy = true;
    try { image = await resizeAvatar(file); } catch (ex) { imgErr = ex.message; }
    imgBusy = false;
  }
  async function usePhotoLink() {
    const url = imgLink.trim();
    if (!url || imgBusy) return;
    imgErr = ''; imgBusy = true;
    try { image = await resizeAvatarFromUrl(url); imgLink = ''; } catch (ex) { imgErr = ex.message; }
    imgBusy = false;
  }

  const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inviter = $derived(members.find((m) => m.name && m.name !== 'You')?.name || 'Your circle');
  const shownName = $derived(name.trim() || 'friend');
  // Three figures seated inside, behind the door.
  const inside = $derived(
    (members.length ? members.slice(0, 3).map((m) => m.persona) : []).concat(['chesterton', 'augustine', 'peter']).slice(0, 3),
  );

  const opened = $derived(phase === 'open' || phase === 'zoom');
  const zoomed = $derived(phase === 'zoom');
  const doorL = $derived(opened ? 'rotateY(-124deg)' : 'rotateY(0deg)');
  const doorR = $derived(opened ? 'rotateY(124deg)' : 'rotateY(0deg)');
  const knockAnim = $derived(phase === 'knock' ? 'knock .22s ease-in-out 3' : 'none');
  const k1 = $derived(phase === 'knock' ? 'knocktext .7s ease-out both' : 'none');
  const k2 = $derived(phase === 'knock' ? 'knocktext .7s ease-out .3s both' : 'none');
  const welcomeOp = $derived(opened && !zoomed ? 1 : 0);
  const spillOp = $derived(opened ? 1 : 0);
  const zoomT = $derived(zoomed ? 'scale(3.6)' : 'none');
  const sceneOp = $derived(zoomed ? 0 : 1);
  const formOp = $derived(phase === 'join' ? 1 : 0);
  const formPE = $derived(phase === 'join' ? 'auto' : 'none');

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const cyclePersona = () => (persona = PERSONAS[(PERSONAS.indexOf(persona) + 1) % PERSONAS.length]);

  $effect(() => {
    if (flow !== 'arch') return;
    const calc = () => (fit = Math.min(1, window.innerWidth / 390, window.innerHeight / 844));
    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  });

  async function submit(e) {
    e.preventDefault();
    const nm = name.trim();
    if (!nm || busy) return;
    busy = true;
    err = '';
    try {
      if (flow === 'arch' && !reduceMotion) {
        phase = 'knock';
        await wait(760);
        phase = 'open';
        await wait(2500);
        phase = 'zoom';
        await wait(620);
      }
      await onJoin(nm, persona, image);
    } catch (ex) {
      err = ex.message;
      busy = false;
      phase = 'join';
    }
  }
</script>

{#if flow === 'arch'}
  <div class="door-screen">
    <div class="door-stage" class:is-open={opened} style="transform: translate(-50%,-50%) scale({fit})">
      <div class="door-scene-wrap" style="transform: {zoomT}; opacity: {sceneOp}; transition: transform .9s cubic-bezier(.7,0,.3,1), opacity .5s ease .45s">
        <p style="position: absolute; left: 0; right: 0; top: 40px; margin: 0; text-align: center; font-size: 15px; color: #5c594f">{inviter} invited you in</p>
        <div style="position: absolute; left: 50%; top: 70px; margin-left: -100px; width: 200px; display: flex; flex-direction: column; align-items: center; transform-origin: 50% 0; animation: sway 4s ease-in-out infinite">
          <svg width="120" height="22" viewBox="0 0 120 22" aria-hidden="true"><path d="M20 22L60 2l40 20" fill="none" stroke="#2f2a26" stroke-width="1.6"></path><circle cx="60" cy="3" r="3" fill="#2f2a26"></circle></svg>
          <div style="background: #fffdf7; border: 1.6px solid #2f2a26; border-radius: 10px; padding: 8px 16px; font-family: Fraunces, Georgia, serif; font-size: 19px; color: #293d35; white-space: nowrap">{circleName}</div>
        </div>

        <svg style="position: absolute; left: 0; top: 0; pointer-events: none" width="390" height="540" viewBox="0 0 390 540" aria-hidden="true"><path d="M65 302L43 302A152 152 0 0 1 52.2 250L72.8 257.5A130 130 0 0 0 65 302Z" fill="#d8c6a2" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M72.8 257.5L52.2 250A152 152 0 0 1 78.6 204.3L95.4 218.4A130 130 0 0 0 72.8 257.5Z" fill="#e2d3b4" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M95.4 218.4L78.6 204.3A152 152 0 0 1 119 170.4L130 189.4A130 130 0 0 0 95.4 218.4Z" fill="#cfbb94" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M130 189.4L119 170.4A152 152 0 0 1 168.6 152.3L172.4 174A130 130 0 0 0 130 189.4Z" fill="#dccaa8" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M172.4 174L167.4 145.4A159 159 0 0 1 222.6 145.4L217.6 174A130 130 0 0 0 172.4 174Z" fill="#e8dabb" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M217.6 174L221.4 152.3A152 152 0 0 1 271 170.4L260 189.4A130 130 0 0 0 217.6 174Z" fill="#e2d3b4" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M260 189.4L271 170.4A152 152 0 0 1 311.4 204.3L294.6 218.4A130 130 0 0 0 260 189.4Z" fill="#cfbb94" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M294.6 218.4L311.4 204.3A152 152 0 0 1 337.8 250L317.2 257.5A130 130 0 0 0 294.6 218.4Z" fill="#dccaa8" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <path d="M317.2 257.5L337.8 250A152 152 0 0 1 347 302L325 302A130 130 0 0 0 317.2 257.5Z" fill="#d8c6a2" stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"></path>
        <rect x="36.4" y="302" width="28.6" height="41.8" fill="#d8c6a2" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="302" width="28.6" height="41.8" fill="#cfbb94" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="43" y="343.8" width="22" height="27.5" fill="#e2d3b4" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="343.8" width="22" height="27.5" fill="#dccaa8" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="36.4" y="371.3" width="28.6" height="41.8" fill="#cfbb94" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="371.3" width="28.6" height="41.8" fill="#d8c6a2" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="43" y="413.1" width="22" height="27.5" fill="#dccaa8" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="413.1" width="22" height="27.5" fill="#e2d3b4" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="36.4" y="440.6" width="28.6" height="41.8" fill="#d8c6a2" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="440.6" width="28.6" height="41.8" fill="#cfbb94" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="43" y="482.4" width="22" height="27.5" fill="#e2d3b4" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="482.4" width="22" height="27.5" fill="#dccaa8" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="36.4" y="509.9" width="28.6" height="2.1" fill="#cfbb94" stroke="#2f2a26" stroke-width="1.4"></rect>
        <rect x="325" y="509.9" width="28.6" height="2.1" fill="#d8c6a2" stroke="#2f2a26" stroke-width="1.4"></rect><path d="M52 512h286v10H52z" fill="#cdb993" stroke="#2f2a26" stroke-width="1.6"></path><path d="M36 522h318v12H36z" fill="#bfa984" stroke="#2f2a26" stroke-width="1.6"></path></svg>
        <svg style="position: absolute; left: 4px; top: 250px; overflow: visible" width="34" height="66" viewBox="0 0 34 66" aria-hidden="true"><circle cx="17" cy="38" r="26" fill="#ffd98a" opacity=".22" style="animation: lanternglow 3s ease-in-out infinite"></circle><g stroke="#2f2a26" stroke-width="1.5" stroke-linejoin="round"><path d="M3 10h14v6" fill="none"></path><path d="M10 22h14l3 6H7z" fill="#3a3330"></path><path d="M9 28h16v20H9z" fill="#ffe2a0" style="animation: lanternglow 3s ease-in-out infinite"></path><path d="M17 28v20M9 38h16" fill="none" stroke-width="1"></path><path d="M7 48h20l-3 5H10z" fill="#3a3330"></path><path d="M17 16v6M14 18l3-3 3 3" fill="none"></path><path d="M17 53v5" fill="none"></path></g></svg>
        <svg style="position: absolute; left: 352px; top: 250px; overflow: visible" width="34" height="66" viewBox="0 0 34 66" aria-hidden="true"><circle cx="17" cy="38" r="26" fill="#ffd98a" opacity=".22" style="animation: lanternglow 3s ease-in-out infinite"></circle><g stroke="#2f2a26" stroke-width="1.5" stroke-linejoin="round"><path d="M3 10h14v6" fill="none"></path><path d="M10 22h14l3 6H7z" fill="#3a3330"></path><path d="M9 28h16v20H9z" fill="#ffe2a0" style="animation: lanternglow 3s ease-in-out infinite"></path><path d="M17 28v20M9 38h16" fill="none" stroke-width="1"></path><path d="M7 48h20l-3 5H10z" fill="#3a3330"></path><path d="M17 16v6M14 18l3-3 3 3" fill="none"></path><path d="M17 53v5" fill="none"></path></g></svg>
        <svg style="position: absolute; left: 2px; top: 452px; overflow: visible" width="48" height="64" viewBox="0 0 48 64" aria-hidden="true"><g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"><path d="M24 40C14 34 6 22 8 12c8 4 14 14 16 28z" fill="#6f8f6a"></path><path d="M24 40c10-6 18-18 16-28-8 4-14 14-16 28z" fill="#5c7a56"></path><path d="M24 40c-4-12-2-26 2-34 5 8 6 22-2 34z" fill="#7d9c74"></path><path d="M24 40c-8-2-16-6-20-12 8-2 16 2 20 12z" fill="#5c7a56"></path><path d="M10 40h28l-4 22H14z" fill="#b5653e"></path><path d="M8 38h32v6H8z" fill="#c47450"></path></g></svg>
        <svg style="position: absolute; left: 340px; top: 452px; overflow: visible" width="48" height="64" viewBox="0 0 48 64" aria-hidden="true"><g stroke="#2f2a26" stroke-width="1.4" stroke-linejoin="round"><path d="M24 40C14 34 6 22 8 12c8 4 14 14 16 28z" fill="#6f8f6a"></path><path d="M24 40c10-6 18-18 16-28-8 4-14 14-16 28z" fill="#5c7a56"></path><path d="M24 40c-4-12-2-26 2-34 5 8 6 22-2 34z" fill="#7d9c74"></path><path d="M24 40c-8-2-16-6-20-12 8-2 16 2 20 12z" fill="#5c7a56"></path><path d="M10 40h28l-4 22H14z" fill="#b5653e"></path><path d="M8 38h32v6H8z" fill="#c47450"></path></g></svg>
        <div style="position: absolute; left: 50%; top: 172px; margin-left: -130px; width: 260px; height: 340px; border-radius: 130px 130px 0 0; border: 1.8px solid #2f2a26; box-sizing: border-box; overflow: hidden; background: #f3d79f">
          <div style="position: absolute; left: 50%; top: 36px; margin-left: -80px; width: 160px; height: 160px; border-radius: 50%; background: radial-gradient(circle, #fff6dc 0%, rgba(255,246,220,0) 70%); animation: lamp 3s ease-in-out infinite"></div>
          <div style="position: absolute; left: 50%; top: 0; width: 1.5px; height: 60px; background: #2f2a26"></div>
          <div style="position: absolute; left: 50%; top: 58px; margin-left: -14px; width: 28px; height: 14px; border-radius: 14px 14px 2px 2px; background: #b08a3c; border: 1.5px solid #2f2a26; box-sizing: border-box"></div>
          <div style="position: absolute; left: 0; right: 0; bottom: 0; height: 90px; background: #d8b382; border-top: 1.5px solid #2f2a26"></div>
          <div class="in-fig" style="left: 14px; bottom: 58px">{@html figureSvg(inside[0])}</div>
          <div class="in-fig" style="left: 92px; bottom: 64px; animation-delay: -.2s">{@html figureSvg(inside[1])}</div>
          <div class="in-fig" style="left: 170px; bottom: 58px; animation-delay: -.4s">{@html figureSvg(inside[2])}</div>
          <svg style="position: absolute; left: 6px; bottom: 10px" width="248" height="58" viewBox="0 0 248 58" aria-hidden="true"><rect x="10" y="26" width="18" height="30" fill="#8a5a33" stroke="#2f2a26" stroke-width="1.4"></rect><rect x="220" y="26" width="18" height="30" fill="#8a5a33" stroke="#2f2a26" stroke-width="1.4"></rect><rect x="4" y="8" width="240" height="20" rx="4" fill="#a06a38" stroke="#2f2a26" stroke-width="1.6"></rect><rect x="4" y="22" width="240" height="8" fill="#8a5a33" stroke="#2f2a26" stroke-width="1.4"></rect></svg>
          <div style="position: absolute; left: 50%; top: 92px; margin-left: -70px; width: 140px; text-align: center; background: #fffdf7; border: 1.5px solid #2f2a26; border-radius: 12px; padding: 6px 8px; box-sizing: border-box; font-family: Fraunces, Georgia, serif; font-size: 15px; color: #293d35; opacity: {welcomeOp}; transition: opacity .3s ease .5s">Come in, {shownName}!</div>
        </div>
        <div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 390px; height: 560px; pointer-events: none; clip-path: polygon(65px 512px, 325px 512px, 372px 548px, 18px 548px); background: rgba(255,214,140,.55); opacity: {spillOp}; transition: opacity 1.2s ease .3s"></div>
        <div style="position: absolute; left: 50%; margin-left: -130px; top: 172px; width: 260px; height: 340px; perspective: 620px; perspective-origin: 50% 40%; pointer-events: none; animation: {knockAnim}"><div style="position: absolute; left: 0; top: 0; width: 130px; height: 340px; transform-origin: 0 50%; transform: {doorL}; transition: transform 2.3s cubic-bezier(.25,.9,.3,1.04); transform-style: preserve-3d"><div style="position: absolute; inset: 0; clip-path: path('M0 130A130 130 0 0 1 130 0L130 340L0 340Z'); backface-visibility: hidden"><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0; display: block" aria-hidden="true"><rect x="0" y="0" width="130" height="340" fill="#8a5a3c"></rect><path d="M32.5 0V340" stroke="#5e3c27" stroke-width="1.3"></path><path d="M65 0V340" stroke="#5e3c27" stroke-width="1.3"></path><path d="M97.5 0V340" stroke="#5e3c27" stroke-width="1.3"></path><path d="M10.2 47.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M10.2 156.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M10.2 210.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M10.2 299.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 54.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 163.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 217.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 306.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 48.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 157.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 211.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 300.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 55.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 164.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 218.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 307.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><rect x="0" y="316" width="130" height="18" fill="#74492f" stroke="#5e3c27" stroke-width="1.2"></rect><rect x="0" y="97.5" width="96.2" height="9" rx="2" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></rect><circle cx="96.2" cy="102" r="6.5" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></circle><circle cx="96.2" cy="102" r="2.2" fill="#8a5a3c"></circle><circle cx="10" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="25" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="40" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="55" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="70" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="85" cy="102" r="1.5" fill="#9b938c"></circle><rect x="0" y="253.9" width="96.2" height="9" rx="2" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></rect><circle cx="96.2" cy="258.4" r="6.5" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></circle><circle cx="96.2" cy="258.4" r="2.2" fill="#8a5a3c"></circle><circle cx="10" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="25" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="40" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="55" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="70" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="85" cy="258.4" r="1.5" fill="#9b938c"></circle><path d="M130 0V340" stroke="rgba(0,0,0,.28)" stroke-width="4"></path><circle cx="114" cy="180.2" r="6" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></circle><circle cx="114" cy="191.2" r="10" fill="none" stroke="#b08a3c" stroke-width="3.2"></circle><circle cx="114" cy="191.2" r="10" fill="none" stroke="#2f2a26" stroke-width="0.8"></circle></svg><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0" aria-hidden="true"><path d="M0 130A130 130 0 0 1 130 0L130 340L0 340Z" fill="none" stroke="#2f2a26" stroke-width="3.6"></path></svg></div><div style="position: absolute; inset: 0; clip-path: path('M0 0A130 130 0 0 1 130 130L130 340L0 340Z'); transform: rotateY(180deg); backface-visibility: hidden"><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0; display: block" aria-hidden="true"><rect x="0" y="0" width="130" height="340" fill="#7a4e33"></rect><path d="M32.5 0V340" stroke="#5a3a26" stroke-width="1.2"></path><path d="M65 0V340" stroke="#5a3a26" stroke-width="1.2"></path><path d="M97.5 0V340" stroke="#5a3a26" stroke-width="1.2"></path><rect x="4" y="93" width="122" height="18" fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"></rect><rect x="4" y="249.4" width="122" height="18" fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"></rect><path d="M6 249.4L124 111L124 129L6 267.4Z" fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"></path><circle cx="12" cy="102" r="1.8" fill="#9b938c"></circle><circle cx="118" cy="102" r="1.8" fill="#9b938c"></circle><circle cx="12" cy="258.4" r="1.8" fill="#9b938c"></circle><circle cx="118" cy="258.4" r="1.8" fill="#9b938c"></circle></svg><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0" aria-hidden="true"><path d="M0 0A130 130 0 0 1 130 130L130 340L0 340Z" fill="none" stroke="#2f2a26" stroke-width="3.6"></path></svg></div><div style="position: absolute; left: 130px; top: 0; width: 12px; height: 340px; transform-origin: 0 50%; transform: rotateY(90deg); background: #5e3c27; box-shadow: inset 0 0 0 1px #2f2a26"></div></div><div style="position: absolute; left: 130px; top: 0; width: 130px; height: 340px; transform-origin: 100% 50%; transform: {doorR}; transition: transform 2.3s cubic-bezier(.25,.9,.3,1.04); transform-style: preserve-3d"><div style="position: absolute; inset: 0; clip-path: path('M0 0A130 130 0 0 1 130 130L130 340L0 340Z'); backface-visibility: hidden"><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0; display: block" aria-hidden="true"><rect x="0" y="0" width="130" height="340" fill="#8a5a3c"></rect><path d="M32.5 0V340" stroke="#5e3c27" stroke-width="1.3"></path><path d="M65 0V340" stroke="#5e3c27" stroke-width="1.3"></path><path d="M97.5 0V340" stroke="#5e3c27" stroke-width="1.3"></path><path d="M10.2 47.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M10.2 156.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M10.2 210.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M10.2 299.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 54.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 163.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 217.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M42.8 306.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 48.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 157.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 211.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M75.2 300.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 55.6q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 164.4q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 218.8q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><path d="M107.8 307.2q4 -3 8 0t8 0" fill="none" stroke="#74492f" stroke-width="1"></path><rect x="0" y="316" width="130" height="18" fill="#74492f" stroke="#5e3c27" stroke-width="1.2"></rect><rect x="33.8" y="97.5" width="96.2" height="9" rx="2" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></rect><circle cx="33.8" cy="102" r="6.5" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></circle><circle cx="33.8" cy="102" r="2.2" fill="#8a5a3c"></circle><circle cx="120" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="105" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="90" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="75" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="60" cy="102" r="1.5" fill="#9b938c"></circle><circle cx="45" cy="102" r="1.5" fill="#9b938c"></circle><rect x="33.8" y="253.9" width="96.2" height="9" rx="2" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></rect><circle cx="33.8" cy="258.4" r="6.5" fill="#3a3330" stroke="#2f2a26" stroke-width="1"></circle><circle cx="33.8" cy="258.4" r="2.2" fill="#8a5a3c"></circle><circle cx="120" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="105" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="90" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="75" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="60" cy="258.4" r="1.5" fill="#9b938c"></circle><circle cx="45" cy="258.4" r="1.5" fill="#9b938c"></circle><path d="M0 0V340" stroke="rgba(0,0,0,.28)" stroke-width="4"></path><rect x="12.5" y="166.2" width="7" height="30" rx="3.5" fill="#b08a3c" stroke="#2f2a26" stroke-width="1.2"></rect></svg><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0" aria-hidden="true"><path d="M0 0A130 130 0 0 1 130 130L130 340L0 340Z" fill="none" stroke="#2f2a26" stroke-width="3.6"></path></svg></div><div style="position: absolute; inset: 0; clip-path: path('M0 130A130 130 0 0 1 130 0L130 340L0 340Z'); transform: rotateY(180deg); backface-visibility: hidden"><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0" aria-hidden="true"><rect x="0" y="0" width="130" height="340" fill="#7a4e33"></rect><path d="M32.5 0V340" stroke="#5a3a26" stroke-width="1.2"></path><path d="M65 0V340" stroke="#5a3a26" stroke-width="1.2"></path><path d="M97.5 0V340" stroke="#5a3a26" stroke-width="1.2"></path><rect x="4" y="93" width="122" height="18" fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"></rect><rect x="4" y="249.4" width="122" height="18" fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"></rect><path d="M6 249.4L124 111L124 129L6 267.4Z" fill="#8a5a3c" stroke="#4a2f1f" stroke-width="1.2"></path><circle cx="12" cy="102" r="1.8" fill="#9b938c"></circle><circle cx="118" cy="102" r="1.8" fill="#9b938c"></circle><circle cx="12" cy="258.4" r="1.8" fill="#9b938c"></circle><circle cx="118" cy="258.4" r="1.8" fill="#9b938c"></circle></svg><svg width="130" height="340" viewBox="0 0 130 340" style="position: absolute; inset: 0" aria-hidden="true"><path d="M0 130A130 130 0 0 1 130 0L130 340L0 340Z" fill="none" stroke="#2f2a26" stroke-width="3.6"></path></svg></div><div style="position: absolute; left: -12px; top: 0; width: 12px; height: 340px; transform-origin: 100% 50%; transform: rotateY(-90deg); background: #5e3c27; box-shadow: inset 0 0 0 1px #2f2a26"></div></div></div>
      </div>

      <span style="position: absolute; left: 290px; top: 300px; font-family: Fraunces, Georgia, serif; font-style: italic; font-size: 17px; color: #293d35; opacity: 0; animation: {k1}">knock</span>
      <span style="position: absolute; left: 300px; top: 270px; font-family: Fraunces, Georgia, serif; font-style: italic; font-size: 17px; color: #293d35; opacity: 0; animation: {k2}">knock</span>

      <form onsubmit={submit} style="position: absolute; left: 24px; right: 24px; top: 548px; bottom: 36px; display: flex; flex-direction: column; gap: 12px; opacity: {formOp}; transition: opacity .3s ease; pointer-events: {formPE}">
        <div style="display: flex; gap: 10px; align-items: center">
          <label for="dn" style="position: absolute; width: 1px; height: 1px; overflow: hidden">Your name</label>
          <input id="dn" bind:value={name} required maxlength="30" autocomplete="given-name" placeholder="Your first name" class="door-form-input" />
          <button type="button" onclick={cyclePersona} aria-label="Change your figure" class="door-fig-btn">{@html figureSvg(persona)}</button>
        </div>
        <p style="margin: 0; font-size: 13px; color: #5c594f">Tap your figure to change it.</p>
        <p class="err">{err}</p>
        <button type="submit" class="door-knock-btn" disabled={busy}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11.5v-2a1.5 1.5 0 0 1 3 0V12M14 10.5a1.5 1.5 0 0 1 3 0V12M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5.2-3L4.5 15a1.6 1.6 0 0 1 2.7-1.7L8 14.5"></path></svg>Knock</button>
      </form>
    </div>
  </div>
{:else}
  <div class="scrim join-scrim">
    <div class="join-sheet chair">
      <p class="join-kicker">{inviter} saved you a seat for</p>
      <h1 class="join-title">{circleName}</h1>
      <div class="seat-row">
        {#each members.slice(0, 4) as m (m.id)}
          <div class="seat"><div class="seat-fig">{@html figureSvg(m.persona)}</div><span>{m.name}</span></div>
        {/each}
        <div class="seat you">
          <span class="seat-badge">Your seat</span>
          <div class="seat-fig">{@html figureSvg(persona, { image })}</div>
          <span class="seat-card">{name || 'You'}</span>
        </div>
      </div>

      <form onsubmit={submit}>
        <div class="field-label">Write your name on the card</div>
        <input bind:value={name} required maxlength="30" placeholder="e.g. Anna" autocomplete="given-name" />
        <div class="field-label">Your figure</div>
        <div class="figure-picker" role="radiogroup" aria-label="Your figure">
          {#each PERSONAS as p}
            <button type="button" class="figure-option" role="radio" aria-checked={p === persona} onclick={() => (persona = p)}>
              {@html figureSvg(p)}<span>{PERSONA_NAMES[p].split(' ').at(-1)}</span>
            </button>
          {/each}
        </div>
        <button type="button" class="more-toggle" aria-expanded={showPhoto} onclick={() => (showPhoto = !showPhoto)}>{showPhoto ? '–' : '+'} Add a photo <span class="opt">optional</span></button>
        {#if showPhoto}
          <div class="avatar-edit">
            <div class="avatar-preview">{@html avatarSvg(persona, 56, image)}</div>
            <div class="avatar-actions">
              <label class="btn ghost sm file-btn">{image ? 'Change' : 'Upload'}<input type="file" accept="image/png,image/jpeg,image/webp" onchange={pickPhoto} hidden /></label>
              {#if image}<button type="button" class="btn ghost sm" onclick={() => (image = '')}>Remove</button>{/if}
            </div>
          </div>
          <div class="avatar-link">
            <input type="url" placeholder="…or paste an image link" bind:value={imgLink} />
            <button type="button" class="btn ghost sm" onclick={usePhotoLink} disabled={imgBusy || !imgLink.trim()}>Use</button>
          </div>
          {#if imgBusy}<p class="small-note">Shrinking your photo…</p>{/if}
          {#if imgErr}<p class="err">{imgErr}</p>{/if}
        {/if}
        <p class="err">{err}</p>
        <div class="sheet-actions"><button type="submit" class="btn primary wide" disabled={busy}>Take a seat</button></div>
      </form>
    </div>
  </div>
{/if}
