export function createCaller(button) {
  const speech = window.speechSynthesis;
  const canSpeak = speech && typeof window.SpeechSynthesisUtterance === 'function';
  // On iPhone, media playback can sound even when the ringer is silenced.
  const useMedia = /iPhone|iPod/.test(window.navigator.userAgent) || !canSpeak;
  const audio = useMedia && typeof window.Audio === 'function' ? new window.Audio() : null;
  let currentCall = 0;
  const stop = () => {
    currentCall++;
    audio?.pause();
    speech?.cancel();
  };
  let enabled = true;
  const preference = 'double-top-caller-v1';

  if (audio || canSpeak) {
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
    const callNumber = currentCall;
    const speak = () => {
      if (!canSpeak || callNumber !== currentCall) return;
      const call = new window.SpeechSynthesisUtterance(text);
      call.lang = 'en-GB';
      const voice = speech.getVoices().find(voice => voice.localService && voice.lang === 'en-GB');
      if (voice) call.voice = voice;
      call.rate = maximum ? 0.75 : 0.95;
      call.pitch = maximum ? 1.05 : 0.85;
      speech.speak(call);
    };

    if (audio) {
      const clip = game.winner !== null ? 'game-shot' : turn.bust || turn.total === 0 ? 'no-score' : turn.total;
      audio.src = `/caller/${clip}.m4a`;
      audio.play().catch(speak);
    } else {
      speak();
    }
  }

  return { announce, stop };
}
