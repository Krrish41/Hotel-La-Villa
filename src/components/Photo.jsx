export default function Photo({ photo, ...rest }) {
  return <img src={photo.src} width={photo.width} height={photo.height} alt={photo.alt} decoding="async" {...rest} />;
}
