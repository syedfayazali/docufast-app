// DocuFast tones (the same family as the DF Shop / DF Rider apps). Files in /public/sounds.
// Phones allow sound only after the person has tapped the app once; otherwise it stays silent.
export function playTone(name) {
  try {
    const a = new Audio(`/sounds/${name}.mp3`);
    a.play().catch(() => {});
  } catch {
    /* no audio: the screen still shows it */
  }
}
