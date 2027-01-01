import { useEffect, useRef, useState } from 'react';
import { RECEPTION } from '../content.js';
import { along, getHour, onHour, useHour } from './hour.js';
import { createNightLight } from './night-light.js';
import Scene from './Scene.jsx';
import Sun from './Sun.jsx';
import { NIGHT } from './VillaView.jsx';
import villaDay from './villa-day.avif';
import villaNight from './villa-night.avif';

// The open gate in the picture, as shares of its width and height
const GATE = { left: 0.4699, right: 0.5301, top: 0.6839, bottom: 0.8386 };
const CENTER = { x: 0.5, y: 0.775 };
const DEEPEST = 30; // how far the picture is enlarged when the gate fills the screen

const CONTROLS = '.sun, .stay-bar, a, button, input, label';
const canPoint = () => matchMedia('(hover: hover)').matches;

// On the way of the sun, or close to it
function isOnPath({ clientX, clientY }, path) {
  const { left, width, bottom, height } = path.getBoundingClientRect();
  const x = ((clientX - left) / width) * 2 - 1;
  const reach = path.querySelector('.handle').offsetWidth / 2 + 12;
  return Math.abs(x) < 1 + (2 * reach) / width && Math.abs(bottom - height * Math.sqrt(Math.max(0, 1 - x * x)) - clientY) < reach;
}

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x) => Math.min(1, Math.max(0, x));

async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// Goes through the gate while the page scrolls: the villa grows, and the reception appears in the arch.
// Everything follows from the scroll position alone, so the way back is the way there.
function useWalk(section, stage, scene, hall) {
  useEffect(() => {
    // The elements themselves: React empties the refs before the last frame is cancelled.
    const [area, pinned, villa, photo] = [section, stage, scene, hall].map((ref) => ref.current);
    const viewBox = pinned.querySelector('.view');
    const title = villa.querySelector('.sky-title');
    let frame = 0;
    const draw = () => {
      frame = 0;
      const way = area.offsetHeight - pinned.offsetHeight;
      // Without a way, as on low screens and with reduced motion, the villa stands still.
      const p = way > 0 ? clamp(-area.getBoundingClientRect().top / way) : 0;
      const zoom = DEEPEST ** (clamp(p / 0.82) ** 1.25);
      const view = { w: pinned.clientWidth, h: viewBox.clientHeight };
      const { offsetWidth: w, offsetHeight: h, offsetLeft: left, offsetTop: top } = villa;
      const screenX = (x) => left + w * (CENTER.x + (x - CENTER.x) * zoom);
      const screenY = (y) => top + h * (CENTER.y + (y - CENTER.y) * zoom);
      const radius = ((GATE.right - GATE.left) / 2) * w * zoom;
      const inset = [screenY(GATE.top), view.w - screenX(GATE.right), view.h - screenY(GATE.bottom), screenX(GATE.left)];
      villa.style.transform = zoom > 1 ? `scale(${zoom})` : '';
      // The letters are above the window by then. Left in, their mask grows 30 times as large, and Chromium drops other
      // layers for it: title, header and dates were gone after the way back.
      title.style.display = zoom > 2.6 ? 'none' : '';
      photo.style.visibility = p > 0.02 ? 'visible' : 'hidden';
      photo.style.opacity = clamp((p - 0.02) / 0.14);
      photo.style.clipPath =
        p < 0.82
          ? `inset(${inset.map((v) => `${v.toFixed(1)}px`).join(' ')} round ${radius.toFixed(1)}px ${radius.toFixed(1)}px 0 0)`
          : '';
      photo.firstElementChild.style.transform = `scale(${1.3 - 0.3 * clamp(p / 0.9)})`;
      photo.lastElementChild.style.opacity = clamp((p - 0.7) / 0.16);
      pinned.classList.toggle('inside', p > 0.6);
      pinned.classList.toggle('through', p >= 0.82);
    };
    const ask = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, [section, stage, scene, hall]);
}

// The first pages of the walk. `children` is the bar with the dates, which stays in view all the way.
export default function Arrival({ children }) {
  const section = useRef(null);
  const stage = useRef(null);
  const scene = useRef(null);
  const canvas = useRef(null);
  const hall = useRef(null);
  const [isLit, setIsLit] = useState(false);
  const hour = useHour();
  useWalk(section, stage, scene, hall);

  useEffect(() => {
    if (isStill()) return;
    const element = canvas.current;
    const area = stage.current;
    const villa = scene.current;
    let isGone = false;
    let hasPointer = false;
    let night;
    let tour;
    const cleanUp = [];

    const place = (e) => {
      const box = villa.getBoundingClientRect();
      return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
    };
    const path = villa.querySelector('.in-sky');
    // Opens the other time of day under the pointer, but not where it takes hold of something, and not under a finger.
    const follow = (e) => {
      if (e.pointerType === 'touch') return;
      hasPointer = true;
      clearInterval(tour);
      if (e.target.closest(CONTROLS) || isOnPath(e, path)) night.lift();
      else night.point(...place(e));
    };
    // Shows once what the pointer can do: the night passes over the windows.
    const showAround = () => {
      const began = performance.now();
      tour = setInterval(() => {
        const t = (performance.now() - began) / 2600;
        if (hasPointer || t > 1) {
          clearInterval(tour);
          if (!hasPointer) night.lift();
          return;
        }
        night.point(0.28 + 0.44 * t, 0.62 + 0.1 * Math.sin(t * Math.PI * 2));
      }, 16);
    };

    Promise.all([loadImage(villaDay), loadImage(villaNight)]).then(([day, dark]) => {
      if (isGone) return;
      night = createNightLight(element, day, dark);
      if (!night) return;
      const fit = () => {
        const { clientWidth: w, clientHeight: h } = element;
        const density = Math.min(1.5, window.devicePixelRatio);
        const share = w / villa.clientWidth;
        night.resize(Math.round(w * density), Math.round(h * density), (1 - share) / 2, share);
      };
      fit();
      if (night.isSlow()) {
        night.destroy();
        return;
      }
      const followHour = () => night.setNight(along(NIGHT, getHour()));
      night.setNight(along(NIGHT, getHour()), true);
      const stopHour = onHour(followHour);
      const sizes = new ResizeObserver(fit);
      sizes.observe(element);
      // Out of view nothing is drawn.
      const watcher = new IntersectionObserver(([entry]) => (entry.isIntersecting ? night.start() : night.stop()));
      watcher.observe(area);
      area.addEventListener('pointermove', follow, { passive: true });
      area.addEventListener('pointerdown', follow, { passive: true });
      area.addEventListener('pointerleave', night.lift);
      area.addEventListener('pointercancel', night.lift);
      const wait = canPoint() && setTimeout(showAround, 900);
      setIsLit(true);
      cleanUp.push(() => {
        stopHour();
        clearTimeout(wait);
        clearInterval(tour);
        sizes.disconnect();
        watcher.disconnect();
        area.removeEventListener('pointermove', follow);
        area.removeEventListener('pointerdown', follow);
        area.removeEventListener('pointerleave', night.lift);
        area.removeEventListener('pointercancel', night.lift);
        night.destroy();
      });
    });
    return () => {
      isGone = true;
      cleanUp.forEach((step) => step());
    };
  }, []);

  return (
    <section className="arrival" ref={section}>
      <div className="arrival-stage" ref={stage}>
        <div className="view">
          <div className="scene" ref={scene}>
            <img
              src={villaDay}
              width="2560"
              height="1440"
              fetchPriority="high"
              alt="Two-storey villa with an open wooden gate, olive trees and a long pool in front"
            />
            {!isLit && <img src={villaNight} width="2560" height="1440" alt="" style={{ opacity: along(NIGHT, hour) }} />}
            <canvas ref={canvas} className={isLit ? 'lit' : undefined} aria-hidden="true" />
            {/* The sky is the mask, so the trees and the roof stand in front of the sun and the letters. */}
            <div className="sky-title">
              <Sun />
              <h1>La Villa</h1>
            </div>
          </div>
          <div className="hall" ref={hall}>
            <Scene {...RECEPTION} />
            <p className="display">100 rooms, 100 keys</p>
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}
