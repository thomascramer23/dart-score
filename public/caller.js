export function createCaller(button) {
  const speech = window.speechSynthesis;
  const stop = () => speech?.cancel();
  let enabled = true;
  const preference = 'double-top-caller-v1';

  if (speech && typeof window.SpeechSynthesisUtterance === 'function') {
    try { enabled = localStorage.getItem(preference) !== 'off'; } catch { /* The toggle still works for this page. */ }
    const updateButton = () => {
      button.setAttribute('aria-pressed', String(enabled));
      button.querySelector('span').textContent = enabled ? 'on' : 'off';
    };
    updateButton();
    button.hidden = false;
    button.onclick = () => {
      enabled = !enabled;
      if (!enabled) stop();
      updateButton();
      try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch { /* The toggle still works for this page. */ }
    };
  }

  function announce(game) {
    if (button.hidden || !enabled) return;
    const turn = game.history.at(-1);
    const maximum = turn.total === 180 && !turn.bust && game.winner === null;
    let text = `${turn.total}!`;
    if (turn.bust || turn.total === 0) text = 'No score!';
    if (maximum) text = 'One hundred and eighty!';
    if (game.winner !== null) text = `Game shot! ${game.names[game.winner]} wins!`;

    stop();
    const call = new window.SpeechSynthesisUtterance(text);
    call.lang = 'en-GB';
    const voice = speech.getVoices().find(voice => voice.localService && voice.lang === 'en-GB');
    if (voice) call.voice = voice;
    call.rate = maximum ? 0.75 : 0.95;
    call.pitch = maximum ? 1.05 : 0.85;
    speech.speak(call);
  }

  return { announce, stop };
}
