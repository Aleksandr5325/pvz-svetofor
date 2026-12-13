export function PeriodFields({
  from,
  to,
  change,
}: {
  from: string;
  to: string;
  change: (part: 'from' | 'to', value: string) => void;
}) {
  return (
    <>
      <label>
        С даты
        <input
          type="date"
          className="form-control"
          value={from}
          onChange={(e) => change('from', e.target.value)}
        />
      </label>
      <label>
        По дату
        <input
          type="date"
          className="form-control"
          value={to}
          onChange={(e) => change('to', e.target.value)}
        />
      </label>
    </>
  );
}
