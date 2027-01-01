import { useHour } from './hour.js';
import { LAYERS, shares } from './room-light.js';
import { file } from './Scene.jsx';

// The room that render/pack.py also saves light by light
const ROOM = 'double-bed';
const NAMES = { morning: 'Morning', noon: 'Noon', evening: 'Evening', moon: 'Moon', lamps: 'Lamps' };

// The lights that a room is added up from, each with its share at the hour of the page.
export default function FiveLights() {
  const now = shares(useHour());
  return (
    <figure className="five-lights">
      <ul>
        {LAYERS.map((layer, i) => (
          <li key={layer}>
            <img src={file(`${ROOM}-wide-only-${layer}`)} alt="" width="480" height="270" loading="lazy" style={{ filter: `brightness(${0.3 + 0.7 * now[i]})` }} />
            {NAMES[layer]} <b>{Math.round(now[i] * 100)} %</b>
          </li>
        ))}
      </ul>
      <figcaption>
        Every room was built and rendered in Blender five times, each time with only one of its lights on. The page adds the five
        pictures up for the hour you choose.
      </figcaption>
    </figure>
  );
}
