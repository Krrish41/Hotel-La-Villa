import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROOM_CAPACITY, ROOM_RATES } from '../../backend/pricing.js';
import { ROOMS } from '../content.js';
import { count, formatMoney } from '../format.js';
import Scene, { prepareScene } from './Scene.jsx';
import Sun from './Sun.jsx';

const LENGTH = 1.35; // screens of scrolling per room
const REST = 0.5; // share of it in which the room stands still
const DEEP = 1.5; // metres the visitor walks into a room before the next one is there

const clamp = (x) => Math.min(1, Math.max(0, x));

// The opening to the next room: an arch that grows out of the floor until it is larger than the screen.
function archAt(q, w, h) {
  if (q <= 0) return 'inset(100% 50% 0 50%)';
  if (q >= 1) return 'none';
  const wide = 1.6 * w * q ** 1.7;
  const high = Math.max(wide * 1.6, 1.5 * h * q ** 1.7);
  const bottom = h * (0.86 + 0.24 * q);
  const side = (w - wide) / 2;
  const r = wide / 2;
  return `inset(${(bottom - high).toFixed(1)}px ${side.toFixed(1)}px ${(h - bottom).toFixed(1)}px ${side.toFixed(1)}px round ${r.toFixed(1)}px ${r.toFixed(1)}px 0 0)`;
}

// The four rooms one after the other. Scrolling walks through the house: each room opens in an arch of the last one.
// Everything follows from the scroll position alone, so the way back is the way there.
export default function RoomWalk() {
  const section = useRef(null);
  const layers = useRef([]);
  const scenes = useRef([]);
  const [current, setCurrent] = useState(0);
  const [isWalk, setIsWalk] = useState(true);

  // A layout effect, because it ends together with the page. An effect ends a moment later, and a picture drawn in between
  // finds no rooms.
  useLayoutEffect(() => {
    const area = section.current;
    const stage = area.firstElementChild;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const way = area.offsetHeight - stage.offsetHeight;
      const w = stage.clientWidth;
      const h = innerHeight;
      // With reduced motion and on low screens the rooms simply lie below each other.
      const walks = way > 0;
      setIsWalk(walks);
      const place = walks ? clamp(-area.getBoundingClientRect().top / way) * (ROOMS.length - 1 + REST) : 0;
      const index = Math.min(ROOMS.length - 1, Math.floor(place));
      const q = index < ROOMS.length - 1 ? clamp((place - index - REST) / (1 - REST)) : 0;
      layers.current.forEach((layer, i) => {
        const isSeen = !walks || i === index || (i === index + 1 && q > 0);
        layer.style.visibility = isSeen ? '' : 'hidden';
        layer.style.clipPath = walks && i === index + 1 ? archAt(q, w, h) : '';
        layer.lastElementChild.style.opacity = !walks || i > index ? '' : 1 - clamp(q / 0.45);
        scenes.current[i]?.walk(walks && i === index ? DEEP * q * q : 0);
      });
      setCurrent(q > 0.5 ? index + 1 : index);
    };
    const ask = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', ask);
      removeEventListener('resize', ask);
    };
  }, []);

  // After everything that the first view needs
  useEffect(() => {
    const prepare = () => ROOMS.forEach((room) => prepareScene(room.slug));
    if (document.readyState === 'complete') prepare();
    else addEventListener('load', prepare, { once: true });
    return () => removeEventListener('load', prepare);
  }, []);

  const goTo = (i) => {
    const area = section.current;
    const way = area.offsetHeight - area.firstElementChild.offsetHeight;
    const top = area.getBoundingClientRect().top + scrollY + (way * i) / (ROOMS.length - 1 + REST) + 2;
    scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <section className="walk" ref={section} style={{ '--length': `${((ROOMS.length - 1 + REST) * LENGTH + 1) * 100}svh` }}>
      <div className="walk-stage">
        <ul>
          {ROOMS.map((room, i) => (
            <li key={room.slug} className="words-on-wall" ref={(layer) => (layers.current[i] = layer)} inert={isWalk && i !== current}>
              <Scene name={room.slug} alt={room.alt} active={!isWalk || Math.abs(i - current) < 2} ref={(scene) => (scenes.current[i] = scene)} />
              <div className="on-wall">
                <h2 className="display">{room.type}</h2>
                <div>
                  <p>{room.summary}</p>
                  <p>
                    <strong>{formatMoney(ROOM_RATES[room.type])}</strong> a night, {count(ROOM_CAPACITY[room.type], 'room')} of this type
                  </p>
                  <Link className="button" to={`/rooms/${room.slug}`} aria-label={`See this room: ${room.type}`}>
                    See this room
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <Sun inWindow />
        {isWalk && (
          <nav className="doors" aria-label="Rooms">
            {ROOMS.map((room, i) => (
              <button key={room.slug} type="button" aria-label={room.type} aria-current={i === current || undefined} onClick={() => goTo(i)} />
            ))}
          </nav>
        )}
      </div>
    </section>
  );
}
