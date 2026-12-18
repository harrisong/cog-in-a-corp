const incidents = [
  ['The espresso machine prints a QR code instead of pouring coffee.', 'Growth moved the espresso behind a sign-up flow.'],
  ['Every flat white comes with fourteen calendar invitations.', 'The milk frother was given write access to everyone’s calendar.'],
  ['Ordering decaf pages the entire on-call rotation.', 'Someone marked caffeine-free as a degraded service.'],
  ['The grinder stops at 99% and asks for peer feedback.', 'Performance review season now includes appliances.'],
] as const;

export function startCoffeeArcade(panel: HTMLElement) {
  let culprit = 0, good = 0, bad = 16, runs = 0, duckTaps = 0;
  let incident: typeof incidents[number];
  let log: string[];
  let duckMessage = '';

  function newRound() {
    culprit = 1 + Math.floor(Math.random() * 16);
    incident = incidents[Math.floor(Math.random() * incidents.length)];
    good = 0; bad = 16; runs = 0; duckTaps = 0; duckMessage = '';
    log = ['#0 pours a perfect cup. #16 reproduces the bug.'];
    render();
  }

  function render() {
    const solved = bad === good + 1;
    const finished = solved || runs === 4;
    const candidates = Array.from({ length: bad - good - 1 }, (_, index) => good + index + 1);
    panel.innerHTML = `<p class="context-banner">${incident[0]}</p>
      <p>One commit broke the build. Every version after it is broken too. Test a build between the last good and first known bad to narrow it down.</p>
      <div class="memory-list"><span class="eyebrow">BREW LOG · ${runs}/4 CI RUNS USED</span>${log.map(line => `<p>${line}</p>`).join('')}</div>
      ${finished ? '' : `<p class="context-banner" data-brew-suspects>${bad - good} possible culprits: #${good + 1} through #${bad}. Build #${bad} already failed; it could still be the first bad build.</p>`}
      ${finished ? `<h3>${solved ? 'Coffee restored' : 'CI budget exhausted'} · culprit #${culprit}</h3><p>${incident[1]} ${solved ? 'Your postmortem fits on a napkin.' : 'Next time, test halfway between green and red.'}</p><button class="secondary-button" data-rebrew>Another outage?</button>` : `<div class="remote-contacts"><span class="eyebrow">CHOOSE A BUILD TO TEST</span>${candidates.map(build => `<button class="secondary-button" data-brew="${build}" aria-label="Test build ${build}">#${build}</button>`).join('')}</div>`}
      <button class="text-button" data-duck aria-label="Squeeze the coffee machine’s rubber duck">🦆 Squeak</button><span role="status" data-quack>${duckMessage}</span>`;
    panel.querySelector<HTMLElement>('[data-brew], [data-rebrew]')?.focus();
  }

  panel.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    if (button.hasAttribute('data-rebrew')) { newRound(); return; }
    if (button.hasAttribute('data-duck')) {
      duckTaps++;
      duckMessage = duckTaps < 3 ? 'Quack.'.repeat(duckTaps) : '🪪 Staff Engineer, Beverage Reliability. Promoted for outstanding work under pressure.';
      panel.querySelector('[data-quack]')!.textContent = duckMessage;
      return;
    }
    const build = Number(button.dataset.brew);
    if (!Number.isInteger(build) || build <= good || build >= bad || runs >= 4) return;
    runs++;
    if (build < culprit) { good = build; log.push(`#${build} PASS · coffee in cup.`); }
    else { bad = build; log.push(`#${build} FAIL · bug reproduced.`); }
    render();
  });
  newRound();
}
