// Shows the message of a failed request, and the content as soon as there is data.
export default function Loaded({ result: { data, error, reload }, children }) {
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button type="button" className="link" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      {data ? children(data) : !error && <p>Loading…</p>}
    </>
  );
}
