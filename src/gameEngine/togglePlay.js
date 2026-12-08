export function togglePlay(context) {
  context.isPlaying.value = !context.isPlaying.value;
  context.log(context.isPlaying.value ? "Scene started." : "Scene paused.");
}
