// Texts and pictures. Rates and room counts come from backend/pricing.js.
import gym from './photos/gym.avif';
import poolByNight from './photos/pool-by-night.avif';
import pool from './photos/pool.avif';
import spaByNight from './photos/spa-by-night.avif';
import spa from './photos/spa.avif';

const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const CC0 = ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'];
const BY_SA = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'];

const photo = (src, width, height, alt, shows, author, file, [license, licenseUrl], night) => ({
  src, night, width, height, alt, shows, author, page: COMMONS + encodeURIComponent(file), license, licenseUrl,
});

export const PHOTOS = {
  spa: photo(spa, 2240, 1935, 'Treatment room with a massage bed in front of a curtained window', 'Spa at Paradisus by Meliá Bali, Indonesia', 'Paradisus Bali', 'YHI_Spa_treatment_room_at_Paradisus_by_Meliá_Bali.jpg', BY_SA, spaByNight),
  gym: photo(gym, 2102, 1401, 'Fitness room with treadmills and weight machines on a green floor', 'Castellum Hotel, Hollókő, Hungary', 'Castellum Hotel Hollókő', 'Castellum_Hotel_Hollókő,_edzőterem_-59.jpg', CC0),
  pool: photo(pool, 2240, 1493, 'Outdoor pool with palm trees and loungers around it', 'Hotel pool, photographed during WikiIndaba 2023', 'Mike Peel (www.mikepeel.net)', 'At_Wiki_Indaba_2023_194.jpg', BY_SA, poolByNight),
};

// The rendered places besides the rooms. `name` is the name of the pictures in src/rooms.
export const RECEPTION = { name: 'reception', alt: 'Reception with a long wooden desk, two lamps and a board with the room keys' };
const BREAKFAST = { name: 'breakfast', alt: 'Long breakfast table with croissants, apples and coffee, two brass lamps above it' };

export const ROOMS = [
  {
    type: 'Single Bed',
    slug: 'single-bed',
    alt: 'Ochre room with one bed, a desk with a chair and arched windows',
    summary: 'One bed and a desk, for one guest.',
    details: ['One single bed', 'Desk by the window', 'Shower room', 'Wi-Fi'],
  },
  {
    type: 'Double Bed',
    slug: 'double-bed',
    alt: 'Blue room with a wide bed between two bedside lamps, and an armchair by the arched windows',
    summary: 'One wide bed and an armchair, for two guests.',
    details: ['One double bed', 'Armchair and side table', 'Bathroom with shower', 'Wi-Fi'],
  },
  {
    type: 'Twin Bed',
    slug: 'twin-bed',
    alt: 'Olive green room with two separate beds, a cabinet and a lounge chair',
    summary: 'Two separate beds, for two guests.',
    details: ['Two single beds', 'Cabinet and lounge chair', 'Bathroom with bathtub', 'Wi-Fi'],
  },
  {
    type: 'Four Bed Suite',
    slug: 'four-bed-suite',
    alt: 'Large clay red room with a row of four beds, and a sofa with a low table by three arched windows',
    summary: 'Four beds in one large room, for a family or a group.',
    details: ['Four single beds', 'Sofa and a low table', 'Two bathrooms', 'Wi-Fi'],
  },
];

// `open` holds the hours from and to.
export const AMENITY_PAGES = {
  dining: {
    title: 'Breakfast',
    scene: BREAKFAST,
    open: [7, 10.5],
    text: 'Breakfast is a buffet, served from 7:00 to 10:30. Add it to your booking once and it covers every morning of the stay.',
    amenity: 'Breakfast',
  },
  spa: {
    title: 'Spa',
    photo: PHOTOS.spa,
    focus: 'bottom', // the part to keep when the photo is cropped
    open: [10, 20],
    text: 'Treatments are given by appointment between 10:00 and 20:00. Spa access is added once per booking, for the whole stay.',
    amenity: 'Spa',
  },
  gym: {
    title: 'Gym',
    photo: PHOTOS.gym,
    open: [6, 22],
    text: 'Treadmills and weight machines, open from 6:00 to 22:00. Gym access is added once per booking, for the whole stay.',
    amenity: 'Gym',
  },
  swimming: {
    title: 'Swimming pool',
    photo: PHOTOS.pool,
    open: [7, 19],
    text: 'The outdoor pool is open from 7:00 to 19:00. All guests can use it at no extra cost.',
  },
};
