<script>
  // A row that turns something on and off. `onturn` hears what it was turned to; when it answers
  // later that this did not work, the switch goes back.
  let { title, about, on, off = false, card = false, onturn } = $props();
  let busy = $state(false);

  async function turn({ currentTarget: box }) {
    const wanted = box.checked;
    const done = onturn(wanted);
    if (!(done instanceof Promise)) return;
    busy = true;
    if (!(await done)) box.checked = !wanted;
    busy = false;
  }
</script>

<label class="switch-row" class:card>
  <span><b>{title}</b><small>{about}</small></span><input
    type="checkbox"
    switch
    role="switch"
    checked={on}
    disabled={off || busy}
    onchange={turn}
  />
</label>
