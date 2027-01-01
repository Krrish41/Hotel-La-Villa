import { lightOf, useHour } from '../villa/hour.js';

// A photo, at night the one that was calculated for the night
export default function Photo({ photo, ...rest }) {
  const isNight = lightOf(useHour()) === 'night';
  return <img src={(isNight && photo.night) || photo.src} width={photo.width} height={photo.height} alt={photo.alt} decoding="async" {...rest} />;
}
