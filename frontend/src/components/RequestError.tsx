export function RequestError({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div className="alert alert-danger m-3" role="alert">
      {message}
      {retry && (
        <button
          type="button"
          className="btn btn-sm btn-outline-danger ms-2"
          onClick={retry}
        >
          Повторить
        </button>
      )}
    </div>
  );
}
