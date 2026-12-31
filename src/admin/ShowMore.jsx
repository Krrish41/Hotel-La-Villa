export const PAGE_SIZE = 50;

export default function ShowMore({ shown, total, onShow }) {
  if (total <= shown) return null;
  return (
    <button type="button" className="button quiet" onClick={() => onShow(shown + PAGE_SIZE)}>
      Show {Math.min(PAGE_SIZE, total - shown)} more
    </button>
  );
}
