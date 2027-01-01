import { ROOMS } from '../content.js';
import { useHour } from './hour.js';
import { LAYERS, shares } from './room-light.js';
import Scene, { file } from './Scene.jsx';

// The one that render/pack.py also saves light by light
const ROOM = ROOMS.find((room) => room.slug === 'double-bed');
const NAMES = { morning: 'Morning', noon: 'Noon', evening: 'Evening', moon: 'Moon', lamps: 'Lamps' };

// A room, and below it the lights it is added up from, each with its share at the hour of the page.
export default function FiveLights() {
  const now = shares(useHour());
  return (
    <figure className="five-lights">
      <div>
        <Scene name={ROOM.slug} alt={ROOM.alt} eager />
      </div>
      <figcaption>The {ROOM.type} room, added up from five lights</figcaption>
      <ul>
        {LAYERS.map((layer, i) => (
          <li key={layer}>
            <img src={file(`${ROOM.slug}-wide-only-${layer}`)} alt="" width="480" height="270" style={{ opacity: 0.2 + 0.8 * now[i] }} />
            {NAMES[layer]} <b>{Math.round(now[i] * 100)} %</b>
          </li>
        ))}
      </ul>
    </figure>
  );
}
