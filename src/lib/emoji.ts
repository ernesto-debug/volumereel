/** One emoji per reaction type, for dropdowns, tiles and the viewer. */
const EMOJI: Record<string, string> = {
  Shock: '😱', Surprise: '😮', Gasp: '😯', 'Jaw drop': '😲', 'Cant believe it': '🤯', Confused: '😕', Disgust: '🤢', Disgusted: '🤢',
  Annoyed: '😒', 'Eye roll': '🙄', 'Side eye': '👀', Laugh: '😂', Laughing: '😂', Giggling: '🤭', Happy: '😊', Excited: '🤩',
  Embarrassed: '😳', 'Hand over mouth': '🫢', Sad: '😢', Crying: '😭', Bored: '😐', Tired: '😴', Scared: '😨',
}
export const emojiFor = (emotion: string) => EMOJI[emotion] ?? '🙂'
