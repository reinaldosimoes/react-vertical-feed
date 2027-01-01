import { createRoot } from 'react-dom/client';
import { VerticalFeed } from 'react-vertical-feed';

const autoPlay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const items = ['clouds', 'wind'].map(id => ({
  id,
  src: `./videos/${id}.mp4`,
  controls: true,
  muted: true,
  playsInline: true,
  autoPlay,
}));

createRoot(document.getElementById('root')!).render(
  <VerticalFeed items={items} style={{ height: '100%' }} />
);
