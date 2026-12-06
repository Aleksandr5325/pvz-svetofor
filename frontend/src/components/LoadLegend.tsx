export function LoadLegend() {
  return (
    <div className="load-legend">
      <span>
        <i className="legend-dot green" />
        Менее 70%
      </span>
      <span>
        <i className="legend-dot yellow" />
        70–100%
      </span>
      <span>
        <i className="legend-dot red" />
        Больше 100%
      </span>
      <span>
        <i className="legend-dot gray" />
        Закрыт / нет данных
      </span>
    </div>
  );
}
