import { getHour, lightOf, useHour } from '../villa/hour.js';

// A photo, at night the one that was calculated for the night
const sourceAt = (photo, hour) => (lightOf(hour) === 'night' && photo.night) || photo.src;

// Fetches it before it comes into view
export function preparePhoto(photo) {
  const image = new Image();
  image.fetchPriority = 'low';
  image.src = sourceAt(photo, getHour());
}

export default function Photo({ photo, ...rest }) {
  return <img src={sourceAt(photo, useHour())} width={photo.width} height={photo.height} alt={photo.alt} decoding="async" {...rest} />;
}
