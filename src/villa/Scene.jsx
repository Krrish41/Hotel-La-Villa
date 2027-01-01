import { useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react';
import rooms from '../rooms/rooms.json';
import { getHour, lightOf, onHour, useHour } from './hour.js';
import { LAYERS, canDrawRooms, createRoomLight } from './room-light.js';

// Always files: a small picture inside the script could not be fetched under the content policy of the site.
const FILES = import.meta.glob('../rooms/*.avif', { eager: true, query: '?url&no-inline', import: 'default' });
export const file = (name) => FILES[`../rooms/${name}.avif`];

const upright = matchMedia('(max-aspect-ratio: 4/5)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const LIGHTS = ['day', 'evening', 'night'];

function watchUpright(tell) {
  upright.addEventListener('change', tell);
  return () => upright.removeEventListener('change', tell);
}

// The colour of the wall, which a scene shows until its picture is there
export function wallOf(key) {
  const { day, evening, night } = rooms[key].walls;
  return { '--wall-day': day, '--wall-evening': evening, '--wall-night': night };
}

async function loadFile(src) {
  const answer = await fetch(src);
  if (!answer.ok) throw new Error(`${src}: ${answer.status}`);
  return answer.blob();
}

const nextPicture = () => new Promise(requestAnimationFrame);

// Hands the lights of a room to the graphics card, one per picture of the screen, so that the scrolling never waits for
// all six. As bitmaps, because the browser unpacks those beside the page. An image element would be unpacked a second time
// while the card takes it, and the page stands still for that time. Null if the room is no longer needed.
async function lightUp(canvas, files, room, isGone) {
  await nextPicture();
  const light = isGone() ? null : createRoomLight(canvas, room);
  if (!light) return null;
  for (const [unit, one] of files.entries()) {
    if (isGone()) break;
    const picture = await createImageBitmap(one);
    await nextPicture();
    if (!isGone()) light.add(unit, picture);
    picture.close();
  }
  await nextPicture();
  if (!isGone()) return light;
  light.destroy();
  return null;
}

// Two rooms that come near at the same time take turns.
let turn = Promise.resolve();
function inTurn(work) {
  const own = turn.then(work);
  turn = own.catch(() => {});
  return own;
}

// Fetches the finished picture of a scene before it comes into view, so that a fast visitor doesn't pass an empty wall.
export function prepareScene(name, hour = getHour()) {
  const image = new Image();
  image.fetchPriority = 'low';
  image.src = file(`${name}-${upright.matches ? 'tall' : 'wide'}-by-${lightOf(hour)}`);
}

// The finished pictures of the day, the evening and the night, one over the other, so that the light changes softly.
// Each is loaded when its light is needed for the first time, and the last one stays until then.
export function SceneStill({ name, shot = 'tall', alt, eager }) {
  const light = lightOf(useHour());
  const [needed, setNeeded] = useState([light]);
  const [loaded, setLoaded] = useState([]);
  const [now, setNow] = useState(light);
  if (!needed.includes(light)) setNeeded([...needed, light]);
  if (now !== light && loaded.includes(light)) setNow(light);
  return LIGHTS.filter((one) => needed.includes(one)).map((one) => (
    <img
      key={one}
      src={file(`${name}-${shot}-by-${one}`)}
      alt={one === now ? alt : ''}
      loading={eager ? 'eager' : 'lazy'}
      className={one === now ? 'still now' : 'still'}
      onLoad={() => setLoaded((old) => [...old, one])}
    />
  ));
}

// A rendered room in the light of the hour. Until its lights are loaded, and without WebGL, it is a still picture
// of the day, the evening or the night. `ref.current.walk(metres)` moves the visitor into the room.
// Without `active`, for a room that is far away, it loads nothing and gives its memory back.
export default function Scene({ name, alt, eager, active = true, ref }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const view = useRef({ walk: 0, ask: () => {} });
  const shot = useSyncExternalStore(watchUpright, () => (upright.matches ? 'tall' : 'wide'));
  const [isLit, setIsLit] = useState(false);
  const key = `${name}-${shot}`;

  useImperativeHandle(ref, () => ({
    walk(metres) {
      if (view.current.walk === metres) return;
      view.current.walk = metres;
      view.current.ask();
    },
  }), []);

  useEffect(() => {
    if (!active) return undefined;
    const area = box.current;
    const element = canvas.current;
    let isGone = false;
    let isNear = false;
    let isLoading = false;
    let room = null;
    let frame = 0;
    let last = 0;
    let hour = getHour();
    const look = { x: 0, y: 0, toX: 0, toY: 0 };

    // Draws only while something moves: the hour, the pointer or the way into the room. Every step follows from the time
    // since the last picture, so the view moves at the same speed at 60 and at 360 pictures a second.
    const draw = (now) => {
      frame = 0;
      if (!room || !isNear) {
        last = 0;
        return;
      }
      const passed = last ? Math.min(50, now - last) : 0;
      const ease = still.matches ? 1 : 1 - Math.exp(-passed / 110);
      look.x += (look.toX - look.x) * ease;
      look.y += (look.toY - look.y) * ease;
      hour += (getHour() - hour) * ease;
      room.draw(hour, look.x, look.y, view.current.walk);
      const rest = Math.abs(look.toX - look.x) + Math.abs(look.toY - look.y) + Math.abs(getHour() - hour);
      last = rest > 0.002 ? now : 0;
      if (last) ask();
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    view.current.ask = ask;

    const fit = () => {
      if (!room || !area.clientWidth) return;
      const density = Math.min(1.5, devicePixelRatio);
      room.resize(Math.round(area.clientWidth * density), Math.round(area.clientHeight * density));
      // At once, because a canvas with a new size is empty until the next picture.
      room.draw(hour, look.x, look.y, view.current.walk);
    };
    const load = async () => {
      if (isLoading || room || isGone) return;
      isLoading = true;
      try {
        if (!canDrawRooms()) return;
        const files = await Promise.all([...LAYERS, 'near'].map((layer) => loadFile(file(`${key}-${layer}`))));
        room = await inTurn(() => lightUp(element, files, rooms[key], () => isGone));
        if (!room) return;
        hour = getHour();
        fit();
        if (room.isSlow()) {
          room.destroy();
          room = null;
          isGone = true;
          return;
        }
        setIsLit(true);
      } catch {
        // A light did not arrive. The still picture stays.
      } finally {
        isLoading = false;
      }
    };
    const point = (event) => {
      if (still.matches || event.pointerType === 'touch') return;
      look.toX = (event.clientX / innerWidth) * 2 - 1;
      look.toY = (event.clientY / innerHeight) * 2 - 1;
      ask();
    };
    const lost = (event) => {
      event.preventDefault();
      room = null;
      setIsLit(false);
    };
    const back = () => load();

    const watcher = new IntersectionObserver(
      ([entry]) => {
        isNear = entry.isIntersecting;
        if (isNear) {
          load();
          ask();
        }
      },
      { rootMargin: '60% 0px' },
    );
    watcher.observe(area);
    const sizes = new ResizeObserver(fit);
    sizes.observe(area);
    const stopHour = onHour(ask);
    addEventListener('pointermove', point, { passive: true });
    element.addEventListener('webglcontextlost', lost);
    element.addEventListener('webglcontextrestored', back);
    return () => {
      isGone = true;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      sizes.disconnect();
      stopHour();
      removeEventListener('pointermove', point);
      element.removeEventListener('webglcontextlost', lost);
      element.removeEventListener('webglcontextrestored', back);
      room?.destroy();
      setIsLit(false);
    };
  }, [key, active]);

  return (
    <div className="room-view" ref={box} style={wallOf(key)}>
      {active && <SceneStill key={key} {...{ name, shot, alt, eager }} />}
      {/* A new element every time, because a canvas keeps its first WebGL context. */}
      <canvas key={`${key} ${active}`} ref={canvas} className={isLit ? 'lit' : undefined} aria-hidden="true" />
    </div>
  );
}
