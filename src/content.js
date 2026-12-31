// Texts and photos. Rates and room counts come from backend/pricing.js.
import breakfast from './photos/breakfast.jpg';
import courtyard from './photos/courtyard.jpg';
import doubleBed from './photos/double-bed.jpg';
import fourBedSuite from './photos/four-bed-suite.jpg';
import gym from './photos/gym.jpg';
import pool from './photos/pool.jpg';
import singleBed from './photos/single-bed.jpg';
import spa from './photos/spa.jpg';
import twinBed from './photos/twin-bed.jpg';

const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const CC0 = ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'];
const BY = ['CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'];
const BY_SA = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'];

const photo = (src, width, height, alt, shows, author, file, [license, licenseUrl]) => ({
  src, width, height, alt, shows, author, page: COMMONS + encodeURIComponent(file), license, licenseUrl,
});

export const PHOTOS = {
  courtyard: photo(courtyard, 1280, 960, 'Hotel courtyard with arches, balconies and a fountain in the middle', 'Ranthambhore Heritage Haveli Hotel, India', 'Mustang Joe', 'Courtyard_of_the_Ranthambhore_Heritage_Haveli_Hotel_(54364280395).jpg', CC0),
  singleBed: photo(singleBed, 1080, 810, 'Small room with a made bed, a window and a wall-mounted TV', 'Hotel room in São Paulo, Brazil', 'Mike Peel (www.mikepeel.net)', 'At_São_Paulo_2023_023.jpg', BY_SA),
  doubleBed: photo(doubleBed, 1080, 810, 'Wide bed between two lit bedside lamps, with an armchair in the corner', 'Hotel room', 'Kurt Kaiser', 'Bed_in_hotel_room_2.jpg', CC0),
  twinBed: photo(twinBed, 1080, 807, 'Room with two separate beds next to each other', 'Hotel room in Osaka, Japan', 'Aspiringshortlot', 'Osaka_hotel.jpg', BY_SA),
  fourBedSuite: photo(fourBedSuite, 1080, 705, 'Large bright room with a row of beds and a low table', 'Room at Nishimuraya, Kinosaki Onsen, Japan', 'Nishimuraya Kinosaki Onsen', 'Comfort_Twin_Room_in_Triple_Configuration_(21917602991).jpg', BY),
  spa: photo(spa, 1080, 933, 'Treatment room with a massage bed in front of a curtained window', 'Spa at Paradisus by Meliá Bali, Indonesia', 'Paradisus Bali', 'YHI_Spa_treatment_room_at_Paradisus_by_Meliá_Bali.jpg', BY_SA),
  gym: photo(gym, 1080, 720, 'Fitness room with treadmills and weight machines on a green floor', 'Castellum Hotel, Hollókő, Hungary', 'Castellum Hotel Hollókő', 'Castellum_Hotel_Hollókő,_edzőterem_-59.jpg', CC0),
  breakfast: photo(breakfast, 1080, 720, 'Breakfast buffet with two long wooden counters', 'Castellum Hotel, Hollókő, Hungary', 'Castellum Hotel Hollókő', 'Castellum_Hotel_Hollókő,_belső,_étterem_-29.jpg', CC0),
  pool: photo(pool, 1080, 720, 'Outdoor pool with palm trees and loungers around it', 'Hotel pool, photographed during WikiIndaba 2023', 'Mike Peel (www.mikepeel.net)', 'At_Wiki_Indaba_2023_194.jpg', BY_SA),
};

export const ROOMS = [
  {
    type: 'Single Bed',
    slug: 'single-bed',
    photo: PHOTOS.singleBed,
    summary: 'One bed and a desk, for one guest.',
    details: ['One single bed', 'Desk by the window', 'Shower room', 'Wi-Fi and TV'],
  },
  {
    type: 'Double Bed',
    slug: 'double-bed',
    photo: PHOTOS.doubleBed,
    summary: 'One wide bed and an armchair, for two guests.',
    details: ['One double bed', 'Armchair and side table', 'Bathroom with shower', 'Wi-Fi and TV'],
  },
  {
    type: 'Twin Bed',
    slug: 'twin-bed',
    photo: PHOTOS.twinBed,
    summary: 'Two separate beds, for two guests.',
    details: ['Two single beds', 'Wardrobe and seating', 'Bathroom with bathtub', 'Wi-Fi and TV'],
  },
  {
    type: 'Four Bed Suite',
    slug: 'four-bed-suite',
    photo: PHOTOS.fourBedSuite,
    summary: 'Four beds in one large room, for a family or a group.',
    details: ['Four single beds', 'Sitting area with a low table', 'Two bathrooms', 'Wi-Fi and TV'],
  },
];

export const AMENITY_PAGES = {
  dining: {
    title: 'Breakfast and dining',
    photo: PHOTOS.breakfast,
    text: 'Breakfast is a buffet, served from 7:00 to 10:30. Add it to your booking once and it covers every morning of the stay.',
    amenity: 'Breakfast',
  },
  spa: {
    title: 'Spa',
    photo: PHOTOS.spa,
    focus: 'bottom', // the part to keep when the photo is cropped
    text: 'Treatments are given by appointment between 10:00 and 20:00. Spa access is added once per booking, for the whole stay.',
    amenity: 'Spa',
  },
  gym: {
    title: 'Gym',
    photo: PHOTOS.gym,
    text: 'Treadmills and weight machines, open from 6:00 to 22:00. Gym access is added once per booking, for the whole stay.',
    amenity: 'Gym',
  },
  swimming: {
    title: 'Swimming pool',
    photo: PHOTOS.pool,
    text: 'The outdoor pool is open from 7:00 to 19:00. All guests can use it at no extra cost.',
  },
};
