import { along, useHour } from './hour.js';
import villaDay from './villa-day.avif';
import villaNight from './villa-night.avif';

// How much of the night there is at which hour
export const NIGHT = [[5.5, 1], [7, 0.2], [8.5, 0], [16, 0], [18.5, 0.5], [19.8, 0.85], [21, 1]];

// The villa as scenery behind a page
export default function VillaView() {
  const hour = useHour();
  return (
    <>
      <img src={villaDay} width="2560" height="1440" alt="" />
      <img src={villaNight} width="2560" height="1440" alt="" style={{ opacity: along(NIGHT, hour) }} />
    </>
  );
}
